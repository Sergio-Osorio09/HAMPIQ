from fastapi import Depends, Header, HTTPException, Request
from sqlalchemy.orm import Session

from . import models
from .config import CSRF_COOKIE, SESSION_COOKIE
from .database import get_db
from .security import decode_token
from .util import now_utc

# Métodos que modifican estado: en autenticación por cookie exigen token anti-CSRF.
_UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


def _extract_token(request: Request, authorization: str | None) -> tuple[str, bool]:
    """Devuelve (token, via_cookie). Prioriza el header Authorization (clientes de API
    y pruebas); si no hay, usa la cookie de sesión HttpOnly (el navegador)."""
    if authorization and authorization.lower().startswith("bearer "):
        return authorization.split(" ", 1)[1], False
    cookie = request.cookies.get(SESSION_COOKIE)
    if cookie:
        return cookie, True
    raise HTTPException(status_code=401, detail="No autenticado")


def _check_csrf(request: Request) -> None:
    """Double-submit: en peticiones de escritura autenticadas por cookie, el header
    X-CSRF-Token debe coincidir con la cookie CSRF. Un sitio atacante no puede leer
    la cookie de la víctima ni fijar cabeceras personalizadas entre orígenes."""
    if request.method not in _UNSAFE_METHODS:
        return
    header = request.headers.get("x-csrf-token")
    cookie = request.cookies.get(CSRF_COOKIE)
    if not header or not cookie or header != cookie:
        raise HTTPException(status_code=403, detail="Token anti-CSRF ausente o inválido.")


def get_current_user(
    request: Request,
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> models.User:
    token, via_cookie = _extract_token(request, authorization)
    try:
        payload = decode_token(token)
    except Exception:
        raise HTTPException(status_code=401, detail="Token inválido o expirado")

    jti = payload.get("jti")
    if jti and db.query(models.TokenDenylist).filter(models.TokenDenylist.jti == jti).first():
        raise HTTPException(status_code=401, detail="Sesión finalizada. Inicia sesión de nuevo.")

    if via_cookie:
        _check_csrf(request)

    user = db.query(models.User).filter(models.User.dni == payload.get("sub")).first()
    if not user:
        raise HTTPException(status_code=401, detail="Usuario no encontrado")
    if not user.activo:
        # Cuenta desactivada (por el usuario o un admin): la sesión existente muere.
        raise HTTPException(status_code=401, detail="Esta cuenta está desactivada.")
    return user


def require_role(*roles: str):
    def dep(user: models.User = Depends(get_current_user)) -> models.User:
        if user.role not in roles:
            raise HTTPException(status_code=403, detail="No autorizado para este recurso")
        return user

    return dep


def deny_jti(db: Session, payload: dict) -> None:
    """Inserta el jti del token en la denylist (logout). Purga perezosamente los vencidos."""
    now = now_utc()
    db.query(models.TokenDenylist).filter(models.TokenDenylist.exp < now).delete()
    jti = payload.get("jti")
    exp = payload.get("exp")
    if jti and not db.query(models.TokenDenylist).filter(models.TokenDenylist.jti == jti).first():
        from datetime import datetime, timezone
        exp_dt = datetime.fromtimestamp(exp, tz=timezone.utc).replace(tzinfo=None) if exp else now
        db.add(models.TokenDenylist(jti=jti, exp=exp_dt))
