"""Autogestión de la cuenta del usuario autenticado (contraseña, notificaciones, baja)."""
from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response
from sqlalchemy.orm import Session

from .. import models, schemas, serializers
from ..cookies import clear_session_cookies
from ..database import get_db
from ..deps import deny_jti, get_current_user
from ..security import decode_token, hash_password, verify_password
from ..util import now_utc

router = APIRouter(prefix="/api", tags=["account"])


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
