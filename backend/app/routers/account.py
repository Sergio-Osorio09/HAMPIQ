"""Autogestión de la cuenta del usuario autenticado (contraseña, notificaciones,
verificación de correo, baja)."""
import hashlib
import secrets
import sys
from datetime import timedelta

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response
from sqlalchemy.orm import Session

from .. import config, models, schemas, serializers
from ..cookies import clear_session_cookies
from ..database import get_db
from ..deps import deny_jti, get_current_user
from ..ratelimit import rate_limit
from ..security import decode_token, hash_password, verify_password
from ..util import now_utc

router = APIRouter(prefix="/api", tags=["account"])

# TTL del código de verificación de correo.
_VERIFY_TTL_MIN = 15


def _ip(request: Request) -> str | None:
    return request.client.host if request.client else None


@router.post("/account/password")
def change_password(body: schemas.PasswordChangeRequest, request: Request, user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(body.actual, user.password_hash):
        raise HTTPException(status_code=400, detail="La contraseña actual no es correcta.")
    if len(body.nueva) < 8:
        raise HTTPException(status_code=400, detail="La nueva contraseña debe tener al menos 8 caracteres.")
    if body.nueva == body.actual:
        raise HTTPException(status_code=400, detail="La nueva contraseña debe ser distinta de la actual.")
    user.password_hash = hash_password(body.nueva)
    db.add(models.AuditEntry(
        ts=now_utc(), patient_dni=user.dni if user.role == "paciente" else None,
        actor=f"{user.nombres} {user.apellidos}", actor_dni=user.dni, rol=user.role,
        accion="Cambió su contraseña", ref="—", ip=_ip(request), disp="Web · Hampiq",
    ))
    db.commit()
    return {"ok": True}


@router.post("/account/notifications")
def update_notifications(body: schemas.NotifPrefs, user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Persiste las preferencias de notificación del usuario (antes solo vivían en el cliente)."""
    user.notif_email = body.email
    user.notif_sms = body.sms
    user.notif_push = body.push
    db.commit()
    db.refresh(user)
    return serializers.user_out(user)


@router.post("/account/verify-email/request")
def request_email_verification(user: models.User = Depends(get_current_user), db: Session = Depends(get_db), _rl: None = Depends(rate_limit("verify_email", 10, 60))):
    """Emite un código de 6 dígitos para verificar el correo del usuario autenticado.

    Sin servidor de correo en este prototipo, el «envío» va al log del servidor;
    con HAMPIQ_DEMO_RESET=1 (canal de correo demo) el código viaja en la respuesta.
    Solo el hash del código toca la BD; TTL de 15 min y un solo uso.
    """
    if user.correo_verificado:
        return {"ok": True, "yaVerificado": True}
    if not user.correo:
        raise HTTPException(status_code=400, detail="Tu cuenta no tiene un correo registrado.")
    # Invalida los códigos pendientes: solo el más reciente sirve.
    db.query(models.EmailVerification).filter(
        models.EmailVerification.user_dni == user.dni, models.EmailVerification.used.is_(False),
    ).update({models.EmailVerification.used: True})
    code = f"{secrets.randbelow(1_000_000):06d}"
    now = now_utc()
    db.add(models.EmailVerification(
        user_dni=user.dni, code_hash=hashlib.sha256(code.encode()).hexdigest(),
        created_at=now, expires_at=now + timedelta(minutes=_VERIFY_TTL_MIN), used=False,
    ))
    db.commit()
    print(f"[hampiq] Correo de verificación (demo) para DNI {user.dni} <{user.correo}>: código {code} (vence en {_VERIFY_TTL_MIN} min)", file=sys.stderr)
    out = {"ok": True, "message": f"Enviamos un código de verificación a {user.correo}."}
    if config.DEMO_RESET:
        out["demoCode"] = code
    return out


@router.post("/account/verify-email/confirm")
def confirm_email_verification(body: schemas.VerifyEmailConfirm, request: Request, user: models.User = Depends(get_current_user), db: Session = Depends(get_db), _rl: None = Depends(rate_limit("verify_email", 10, 60))):
    """Confirma el código y marca el correo como verificado (queda auditado)."""
    raw = (body.code or "").strip()
    h = hashlib.sha256(raw.encode()).hexdigest()
    v = db.query(models.EmailVerification).filter(
        models.EmailVerification.user_dni == user.dni,
        models.EmailVerification.code_hash == h,
        models.EmailVerification.used.is_(False),
    ).first()
    if not v or now_utc() > v.expires_at:
        raise HTTPException(status_code=400, detail="Código de verificación inválido o expirado. Solicita uno nuevo.")
    v.used = True
    user.correo_verificado = True
    db.add(models.AuditEntry(
        ts=now_utc(), patient_dni=user.dni if user.role == "paciente" else None,
        actor=f"{user.nombres} {user.apellidos}", actor_dni=user.dni, rol=user.role,
        accion="Verificó su correo electrónico", ref="—", ip=_ip(request), disp="Web · Hampiq",
    ))
    db.commit()
    db.refresh(user)
    return serializers.user_out(user)


@router.post("/account/deactivate")
def deactivate_account(
    body: schemas.DeactivateRequest,
    request: Request,
    response: Response,
    authorization: str | None = Header(default=None),
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Desactiva la propia cuenta (exige la contraseña). Deja la cuenta sin poder
    iniciar sesión e invalida la sesión actual (denylist del JWT + borra cookies)."""
    from .. import config

    if not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=400, detail="La contraseña no es correcta.")
    user.activo = False
    db.add(models.AuditEntry(
        ts=now_utc(), patient_dni=user.dni if user.role == "paciente" else None,
        actor=f"{user.nombres} {user.apellidos}", actor_dni=user.dni, rol=user.role,
        accion="Desactivó su cuenta", ref="—", ip=_ip(request), disp="Web · Hampiq",
    ))
    # Invalida la sesión en curso (igual que el logout server-side).
    raw = None
    if authorization and authorization.lower().startswith("bearer "):
        raw = authorization.split(" ", 1)[1]
    else:
        raw = request.cookies.get(config.SESSION_COOKIE)
    if raw:
        try:
            deny_jti(db, decode_token(raw))
        except Exception:
            pass
    db.commit()
    clear_session_cookies(response)
    return {"ok": True}
