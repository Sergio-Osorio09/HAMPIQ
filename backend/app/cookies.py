"""Emisión/limpieza de las cookies de sesión (JWT HttpOnly) y CSRF."""
from fastapi import Response

from .config import COOKIE_SECURE, CSRF_COOKIE, JWT_EXPIRE_MIN, SESSION_COOKIE
from .security import new_csrf_token

_MAX_AGE = JWT_EXPIRE_MIN * 60


def set_session_cookies(response: Response, token: str) -> str:
    """Fija la cookie de sesión (HttpOnly, no legible por JS → a prueba de robo por XSS)
    y la cookie CSRF (legible, para el double-submit). Devuelve el token CSRF emitido."""
    csrf = new_csrf_token()
    response.set_cookie(
        SESSION_COOKIE, token, max_age=_MAX_AGE, httponly=True,
        samesite="lax", secure=COOKIE_SECURE, path="/",
    )
    response.set_cookie(
        CSRF_COOKIE, csrf, max_age=_MAX_AGE, httponly=False,
        samesite="lax", secure=COOKIE_SECURE, path="/",
    )
    return csrf


def clear_session_cookies(response: Response) -> None:
    response.delete_cookie(SESSION_COOKIE, path="/")
    response.delete_cookie(CSRF_COOKIE, path="/")
