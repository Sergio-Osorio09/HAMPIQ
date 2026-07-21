"""Configuración del backend Hampiq (arranque local con SQLite).

En producción, mover los secretos a variables de entorno y cambiar la base de
datos a PostgreSQL + Redis (según el DAS). Aquí se priorizó correr sin instalar
nada más que Python.
"""
import os
import secrets
from pathlib import Path

# Base de datos: por defecto PostgreSQL local (según el DAS). Se puede sobreescribir
# con HAMPIQ_DATABASE_URL; los tests usan SQLite temporal y también se puede volver a
# SQLite en local si no se quiere levantar Postgres (HAMPIQ_DATABASE_URL=sqlite:///./hampiq.db).
DATABASE_URL = os.environ.get(
    "HAMPIQ_DATABASE_URL",
    "postgresql+psycopg://hampiq:hampiq@localhost:5432/hampiq",
)

# Redis (TTL de tokens + rate-limit). Si no responde, el backend degrada a la BD /
# memoria sin romperse. Se puede desactivar del todo con HAMPIQ_DISABLE_REDIS=1.
REDIS_URL = os.environ.get("HAMPIQ_REDIS_URL", "redis://localhost:6379/0")

# URL pública del frontend, usada para construir el enlace del QR de la tarjeta de
# emergencia (al escanearlo abre la pantalla de Emergencia con el código). Si está
# vacía, se deriva del Referer/Origin de la petición (útil tras un túnel). En un
# despliegue real conviene fijarla: HAMPIQ_PUBLIC_URL=https://tu-dominio.
PUBLIC_URL = os.environ.get("HAMPIQ_PUBLIC_URL", "").strip()


# JWT — el secreto se toma de la variable de entorno HAMPIQ_JWT_SECRET. Si no existe,
# se genera uno aleatorio y se persiste localmente (.jwt_secret, gitignored), para nunca
# usar un valor fijo conocido embebido en el código.
def _jwt_secret() -> str:
    env = os.environ.get("HAMPIQ_JWT_SECRET")
    if env:
        return env
    path = Path(__file__).resolve().parent.parent / ".jwt_secret"
    if path.exists():
        return path.read_text(encoding="utf-8").strip()
    token = secrets.token_urlsafe(48)
    try:
        path.write_text(token, encoding="utf-8")
    except OSError:
        pass
    return token


JWT_SECRET = _jwt_secret()
JWT_ALG = "HS256"
JWT_EXPIRE_MIN = 60 * 8  # 8 horas

# Tokens médicos: alfabeto sin caracteres ambiguos (igual que el prototipo).
TOKEN_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


# Demo: el código de emergencia de cada paciente es aleatorio (ver seed.py) y la
# pantalla de Emergencia es pre-login, así que no puede conocerlo. Con esta bandera
# activada, GET /emergency/demo-code expone el código del paciente semilla para que
# el botón "Simular escaneo de QR" resuelva un código real. Apagada por defecto;
# debe permanecer apagada en producción para no filtrar el código aleatorio.
def _env_flag(name: str) -> bool:
    return os.environ.get(name, "").strip().lower() in {"1", "true", "yes", "on"}


DEMO_EMERGENCY = _env_flag("HAMPIQ_DEMO_EMERGENCY")

# Demo: sin servidor de correo real, el código de restablecimiento de contraseña
# "se envía" al log del servidor. Con esta bandera activa, POST /auth/forgot lo
# devuelve además en la respuesta para poder completar el flujo desde la UI.
# Debe permanecer apagada en producción (el código viajaría por la respuesta HTTP).
DEMO_RESET = _env_flag("HAMPIQ_DEMO_RESET")

# Desactiva por completo el uso de Redis (usa BD/memoria). Útil en pruebas o si no
# hay Memurai/Redis instalado. Aunque esté en falso, el cliente degrada solo si no conecta.
DISABLE_REDIS = _env_flag("HAMPIQ_DISABLE_REDIS")

# Nombre de las cookies de sesión. `hampiq_session` (HttpOnly) transporta el JWT y
# `hampiq_csrf` (legible por JS) es el token anti-CSRF (double-submit). Sobre HTTP
# local no se marca Secure; en producción (HTTPS) debe marcarse.
SESSION_COOKIE = "hampiq_session"
CSRF_COOKIE = "hampiq_csrf"
COOKIE_SECURE = _env_flag("HAMPIQ_COOKIE_SECURE")  # activar tras servir por HTTPS

# CORS: orígenes del frontend en desarrollo (Vite).
CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
]
