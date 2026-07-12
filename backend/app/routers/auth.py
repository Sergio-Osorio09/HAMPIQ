import re

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response
from sqlalchemy.orm import Session

from .. import mfa, models, schemas, serializers
from ..cookies import clear_session_cookies, set_session_cookies
from ..database import get_db
from ..deps import deny_jti, get_current_user
from ..ratelimit import rate_limit
from ..security import create_access_token, decode_token, hash_password, verify_password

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
    if not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="DNI o contraseña incorrectos.")
    # Solo tras verificar la contraseña revelamos el estado de la cuenta (no filtra
    # existencia ante credenciales erróneas).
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


@router.get("/me")
def me(user: models.User = Depends(get_current_user)):
    return serializers.user_out(user)
