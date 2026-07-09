"""Rate limiting por IP: respaldado por Redis (compartido entre procesos/workers)
con degradación a una ventana en memoria si Redis no está disponible.

El respaldo en Redis corrige la debilidad de un limitador puramente en memoria (que
cada worker contaba por separado y se eludía con varios procesos). Se puede desactivar
todo con HAMPIQ_DISABLE_RATELIMIT=1 (lo usan las pruebas).
"""
import os
import time
from collections import defaultdict

from fastapi import HTTPException, Request

from .redis_client import redis_rate_incr

_hits: dict[str, list[float]] = defaultdict(list)
_DISABLED = bool(os.environ.get("HAMPIQ_DISABLE_RATELIMIT"))


def rate_limit(bucket: str, max_calls: int, window_sec: int):
    """Devuelve una dependencia de FastAPI que limita llamadas por IP."""

    def dep(request: Request) -> None:
        if _DISABLED:
            return
        ip = request.client.host if request.client else "desconocido"
        key = f"{bucket}:{ip}"

        # Fast-path Redis (contador de ventana fija compartido).
        count = redis_rate_incr(f"rl:{key}", window_sec)
        if count is not None:
            if count > max_calls:
                raise HTTPException(status_code=429, detail="Demasiados intentos. Espera un momento e inténtalo de nuevo.")
            return

        # Fallback en memoria (ventana deslizante) si no hay Redis.
        now = time.time()
        recent = [t for t in _hits[key] if now - t < window_sec]
        if len(recent) >= max_calls:
            raise HTTPException(status_code=429, detail="Demasiados intentos. Espera un momento e inténtalo de nuevo.")
        recent.append(now)
        _hits[key] = recent

    return dep
