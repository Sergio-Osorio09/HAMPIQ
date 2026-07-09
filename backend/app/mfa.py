"""MFA por TOTP (app autenticadora) y el «reto» efímero del login en dos pasos.

Enrolamiento: se genera un secreto TOTP y se muestra como QR (otpauth://) para
escanear en Google Authenticator/Authy. En el login, si el usuario tiene MFA
activo, el backend no entrega la sesión: entrega un `challenge` firmado de vida
corta; el frontend pide el código de 6 dígitos y lo canjea por la sesión.
"""
import time

import jwt
import pyotp

from .config import JWT_ALG, JWT_SECRET

ISSUER = "Hampiq"
_CHALLENGE_TTL = 5 * 60  # 5 minutos para introducir el código


def new_secret() -> str:
    return pyotp.random_base32()


def provisioning_uri(secret: str, dni: str) -> str:
    return pyotp.TOTP(secret).provisioning_uri(name=f"DNI {dni}", issuer_name=ISSUER)


def verify_code(secret: str, code: str) -> bool:
    if not secret or not code:
        return False
    # valid_window=1 tolera el desfase de reloj de ±30 s con el dispositivo.
    return pyotp.TOTP(secret).verify(code.strip().replace(" ", ""), valid_window=1)


def issue_challenge(dni: str) -> str:
    now = int(time.time())
    return jwt.encode(
        {"sub": dni, "typ": "mfa", "iat": now, "exp": now + _CHALLENGE_TTL},
        JWT_SECRET, algorithm=JWT_ALG,
    )


def verify_challenge(token: str) -> str | None:
    """Devuelve el DNI si el reto es válido y del tipo correcto; None si no."""
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
    except Exception:
        return None
    if payload.get("typ") != "mfa":
        return None
    return payload.get("sub")
