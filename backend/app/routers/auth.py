import hashlib
import re
import secrets
import sys
from datetime import timedelta

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response
from sqlalchemy.orm import Session

from .. import config, mfa, models, schemas, serializers
from ..cookies import clear_session_cookies, set_session_cookies
from ..database import get_db
from ..deps import deny_jti, get_current_user
from ..ratelimit import rate_limit
from ..security import create_access_token, decode_token, hash_password, verify_password
from ..util import now_utc

# TTL del código de restablecimiento de contraseña.
_RESET_TTL_MIN = 15

# Bloqueo temporal anti fuerza bruta: tras N intentos fallidos consecutivos la
# cuenta se bloquea LOCK_MIN minutos. El contador se reinicia con un login válido.
_LOCK_THRESHOLD = 5
_LOCK_MIN = 15

router = APIRouter(prefix="/api", tags=["auth"])

# Hash "señuelo": cuando el DNI no existe, igualamos el coste de verificación para
# no revelar por temporización si una cuenta existe (anti-enumeración de usuarios).
_DUMMY_HASH = hash_password("hampiq-dummy-password-no-account")


def _issue_session(response: Response, user: models.User) -> dict:
    """Emite la sesión: cookie HttpOnly (navegador) y también el token en el cuerpo
    (clientes de API / pruebas). El frontend ignora el token del cuerpo y usa la cookie."""
    token = create_access_token(user.dni, user.role)
    csrf = set_session_cookies(response, token)
    return {"token": token, "csrf": csrf, "user": serializers.user_out(user)}


@router.get("/reniec/{dni}")
def reniec_lookup(dni: str, db: Session = Depends(get_db), _rl: None = Depends(rate_limit("reniec", 20, 60))):
    if not re.fullmatch(r"\d{8}", dni):
        raise HTTPException(status_code=400, detail="El DNI debe tener exactamente 8 dígitos.")
    r = db.query(models.ReniecRecord).filter(models.ReniecRecord.dni == dni).first()
    if not r:
        raise HTTPException(status_code=404, detail="No se encontraron datos para este DNI en RENIEC (demo: prueba 45872136, 70112233 u 08456712).")
    return {"nombres": r.nombres, "apellidos": r.apellidos, "nacimiento": r.nacimiento, "sexo": r.sexo}


@router.post("/auth/register")
def register(body: schemas.RegisterRequest, response: Response, db: Session = Depends(get_db), _rl: None = Depends(rate_limit("register", 10, 60))):
    dni = body.dni.strip()
    if not re.fullmatch(r"\d{8}", dni):
        raise HTTPException(status_code=400, detail="El DNI debe tener exactamente 8 dígitos.")
    if len(re.sub(r"\D", "", body.telefono)) < 9:
        raise HTTPException(status_code=400, detail="Ingresa un teléfono válido (9 dígitos).")
    if len(body.password) < 8:
        raise HTTPException(status_code=400, detail="La contraseña debe tener al menos 8 caracteres.")
    r = db.query(models.ReniecRecord).filter(models.ReniecRecord.dni == dni).first()
    if not r:
        raise HTTPException(status_code=404, detail="No se encontraron datos para este DNI en RENIEC.")
    if db.query(models.User).filter(models.User.dni == dni).first():
        # Anti-enumeración: no revelamos que la cuenta ya existe (ni con un status ni
        # con un mensaje distintivo). Se responde con un error genérico de registro.
        raise HTTPException(status_code=400, detail="No se pudo completar el registro con los datos proporcionados. Si ya tienes una cuenta, inicia sesión.")
    user = models.User(
        dni=dni, password_hash=hash_password(body.password), role="paciente",
        nombres=r.nombres, apellidos=r.apellidos, correo=body.correo, telefono=body.telefono,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    # El paciente nuevo aún no tiene datos vitales cargados (los ingresa un médico con
    # concesión, o se muestran vacíos en su Tarjeta de emergencia). No se siembran aquí:
    # así se preserva el aislamiento entre pacientes (no hereda datos de nadie).
    return _issue_session(response, user)


@router.post("/auth/login")
def login(body: schemas.LoginRequest, response: Response, db: Session = Depends(get_db), _rl: None = Depends(rate_limit("login", 20, 60))):
    user = db.query(models.User).filter(models.User.dni == body.dni.strip()).first()
    # Verificamos siempre (contra un hash señuelo si el usuario no existe) para que
    # el tiempo de respuesta no delate la existencia de la cuenta.
    if not user:
        verify_password(body.password, _DUMMY_HASH)
        raise HTTPException(status_code=401, detail="DNI o contraseña incorrectos.")
    now = now_utc()
    locked = user.locked_until is not None and user.locked_until > now
    if not verify_password(body.password, user.password_hash):
        # Contraseña errónea: SIEMPRE el mismo 401 genérico (anti-enumeración; el
        # estado de bloqueo tampoco se revela a quien no conoce la contraseña).
        if not locked:
            user.failed_logins = (user.failed_logins or 0) + 1
            if user.failed_logins >= _LOCK_THRESHOLD:
                user.locked_until = now + timedelta(minutes=_LOCK_MIN)
                user.failed_logins = 0
                db.add(models.AuditEntry(
                    ts=now, patient_dni=user.dni if user.role == "paciente" else None,
                    actor=f"{user.nombres} {user.apellidos}", actor_dni=user.dni, rol=user.role,
                    accion=f"Cuenta bloqueada {_LOCK_MIN} min por intentos de acceso fallidos", ref="—",
                    ip=None, disp="Web · Hampiq",
                ))
            db.commit()
        raise HTTPException(status_code=401, detail="DNI o contraseña incorrectos.")
    # Solo tras verificar la contraseña revelamos el estado de la cuenta (no filtra
    # existencia ante credenciales erróneas).
    if locked:
        rem = max(1, int((user.locked_until - now).total_seconds() // 60) + 1)
        raise HTTPException(status_code=403, detail=f"Cuenta bloqueada temporalmente por intentos fallidos. Intenta de nuevo en {rem} min.")
    if user.failed_logins or user.locked_until:
        user.failed_logins = 0
        user.locked_until = None
        db.commit()
    if not user.activo:
        raise HTTPException(status_code=403, detail="Esta cuenta está desactivada. Contacta al administrador para reactivarla.")
    if user.mfa_enabled:
        # No se entrega la sesión: se pide el segundo factor con un reto efímero.
        return {"mfaRequired": True, "challenge": mfa.issue_challenge(user.dni)}
    return _issue_session(response, user)


@router.post("/auth/login/mfa")
def login_mfa(body: schemas.MfaLoginRequest, response: Response, db: Session = Depends(get_db), _rl: None = Depends(rate_limit("login", 20, 60))):
    dni = mfa.verify_challenge(body.challenge)
    if not dni:
        raise HTTPException(status_code=401, detail="El reto de verificación expiró. Inicia sesión de nuevo.")
    user = db.query(models.User).filter(models.User.dni == dni).first()
    if not user or not user.mfa_enabled or not mfa.verify_code(user.mfa_secret, body.code):
        raise HTTPException(status_code=401, detail="Código de verificación incorrecto.")
    if not user.activo:
        raise HTTPException(status_code=403, detail="Esta cuenta está desactivada. Contacta al administrador para reactivarla.")
    return _issue_session(response, user)


@router.post("/auth/logout")
def logout(request: Request, response: Response, authorization: str | None = Header(default=None), db: Session = Depends(get_db)):
    """Invalida la sesión del lado del servidor: mete el jti del token en la denylist
    (el JWT deja de servir aunque no haya expirado) y borra las cookies."""
    from .. import config
    raw = None
    if authorization and authorization.lower().startswith("bearer "):
        raw = authorization.split(" ", 1)[1]
    else:
        raw = request.cookies.get(config.SESSION_COOKIE)
    if raw:
        try:
            deny_jti(db, decode_token(raw))
            db.commit()
        except Exception:
            db.rollback()  # token ya inválido/expirado: nada que revocar
    clear_session_cookies(response)
    return {"ok": True}


@router.post("/auth/forgot")
def forgot_password(body: schemas.ForgotRequest, db: Session = Depends(get_db), _rl: None = Depends(rate_limit("forgot", 10, 60))):
    """Solicita el restablecimiento de contraseña (CU: recuperar acceso).

    Anti-enumeración: la respuesta es SIEMPRE la misma, coincidan o no el DNI y el
    correo (no revela si existe la cuenta). Si coinciden, se emite un código de un
    solo uso con TTL de 15 min; se guarda su hash SHA-256 (el código en claro no
    toca la BD) y se invalidan los pendientes anteriores del mismo usuario.

    Sin servidor de correo en este prototipo, el "envío" es el log del servidor;
    con HAMPIQ_DEMO_RESET=1 el código además viaja en la respuesta (solo demo).
    """
    dni = body.dni.strip()
    user = db.query(models.User).filter(models.User.dni == dni).first()
    ok = {"ok": True, "message": "Si los datos coinciden con una cuenta, se envió un código de restablecimiento al correo registrado."}
    if not (user and user.activo and user.correo and body.correo.strip().lower() == user.correo.strip().lower()):
        return ok
    # Invalida códigos pendientes del usuario (solo el más reciente sirve).
    db.query(models.PasswordReset).filter(
        models.PasswordReset.user_dni == dni, models.PasswordReset.used.is_(False),
    ).update({models.PasswordReset.used: True})
    raw = secrets.token_urlsafe(24)
    now = now_utc()
    db.add(models.PasswordReset(
        user_dni=dni, token_hash=hashlib.sha256(raw.encode()).hexdigest(),
        created_at=now, expires_at=now + timedelta(minutes=_RESET_TTL_MIN), used=False,
    ))
    db.commit()
    # "Envío del correo" (demo): queda en el log del servidor.
    print(f"[hampiq] Correo de restablecimiento (demo) para DNI {dni}: código {raw} (vence en {_RESET_TTL_MIN} min)", file=sys.stderr)
    if config.DEMO_RESET:
        return {**ok, "demoToken": raw}
    return ok


@router.post("/auth/reset")
def reset_password(body: schemas.ResetRequest, request: Request, db: Session = Depends(get_db), _rl: None = Depends(rate_limit("reset", 10, 60))):
    """Consuma el restablecimiento: valida el código (hash, TTL, un solo uso) y
    cambia la contraseña. El error es genérico para no dar pistas a fuerza bruta."""
    if len(body.nueva) < 8:
        raise HTTPException(status_code=400, detail="La nueva contraseña debe tener al menos 8 caracteres.")
    h = hashlib.sha256(body.token.strip().encode()).hexdigest()
    pr = db.query(models.PasswordReset).filter(
        models.PasswordReset.token_hash == h, models.PasswordReset.used.is_(False),
    ).first()
    if not pr or now_utc() > pr.expires_at:
        raise HTTPException(status_code=400, detail="Código de restablecimiento inválido o expirado. Solicita uno nuevo.")
    user = db.query(models.User).filter(models.User.dni == pr.user_dni).first()
    if not user or not user.activo:
        raise HTTPException(status_code=400, detail="Código de restablecimiento inválido o expirado. Solicita uno nuevo.")
    user.password_hash = hash_password(body.nueva)
    pr.used = True
    db.add(models.AuditEntry(
        ts=now_utc(), patient_dni=user.dni if user.role == "paciente" else None,
        actor=f"{user.nombres} {user.apellidos}", actor_dni=user.dni, rol=user.role,
        accion="Restableció su contraseña (recuperación de acceso)", ref="—",
        ip=request.client.host if request.client else None, disp="Web · Hampiq",
    ))
    db.commit()
    return {"ok": True}


@router.get("/me")
def me(user: models.User = Depends(get_current_user)):
    return serializers.user_out(user)
