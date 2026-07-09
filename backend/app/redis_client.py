"""Cliente Redis opcional (Memurai en Windows) para TTL de tokens y rate-limit.

Diseño con degradación: si Redis/Memurai no está disponible (o HAMPIQ_DISABLE_REDIS=1),
todas las funciones devuelven None/valores neutros y el backend sigue con la BD
(columna expires_at) y el rate-limit en memoria. Nunca lanza hacia el request.

La BD sigue siendo la FUENTE DE VERDAD del token (usos, revocación, listado). Redis
solo aporta el TTL como caché rápida: por eso solo consideramos "expirado por Redis"
un token que nosotros mismos registramos (set `TRACKED`), para no afectar a los
tokens sembrados directamente en la BD, que nunca pasaron por aquí.
"""
from __future__ import annotations

from .config import DISABLE_REDIS, REDIS_URL

_TRACKED = "hampiq:tracked_tokens"

_client = None
_checked = False


def _get_client():
    global _client, _checked
    if DISABLE_REDIS:
        return None
    if _checked:
        return _client
    _checked = True
    try:
        import redis  # import perezoso: el paquete puede no estar instalado

        # protocol=2 (RESP2): Memurai/Redis antiguos no soportan el handshake HELLO de RESP3.
        c = redis.Redis.from_url(
            REDIS_URL, protocol=2, socket_connect_timeout=0.3, socket_timeout=0.3, decode_responses=True,
        )
        c.ping()
        _client = c
    except Exception:
        _client = None
    return _client


def redis_available() -> bool:
    return _get_client() is not None


def redis_set_token_ttl(code: str, ttl_seconds: int) -> None:
    c = _get_client()
    if not c:
        return
    try:
        c.set(f"token:{code}", "1", ex=max(1, ttl_seconds))
        c.sadd(_TRACKED, code)
    except Exception:
        pass


def redis_token_expired(code: str) -> bool:
    """True solo si Redis está activo, el token fue registrado por la API y su clave
    con TTL ya venció. Para tokens no registrados (sembrados) o Redis caído → False."""
    c = _get_client()
    if not c:
        return False
    try:
        if not c.sismember(_TRACKED, code):
            return False
        return not c.exists(f"token:{code}")
    except Exception:
        return False


def redis_rate_incr(bucket_key: str, window_sec: int) -> int | None:
    """Contador de ventana fija por Redis. Devuelve el nº de hits en la ventana, o
    None si Redis no está disponible (el llamador usa entonces el fallback en memoria)."""
    c = _get_client()
    if not c:
        return None
    try:
        pipe = c.pipeline()
        pipe.incr(bucket_key)
        pipe.expire(bucket_key, window_sec)
        count, _ = pipe.execute()
        return int(count)
    except Exception:
        return None
