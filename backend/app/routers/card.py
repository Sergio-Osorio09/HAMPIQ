"""Tarjeta de emergencia del paciente: genera el QR escaneable con su código.

El QR codifica un enlace a la pantalla de Emergencia con el código incrustado, de
modo que al escanearlo (personal de emergencia) se abra la app y se validen los
datos vitales sin que el paciente intervenga. Solo el dueño obtiene su QR.
"""
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from .. import config, models
from ..database import get_db
from ..deps import require_role
from ..util import qr_data_uri

router = APIRouter(prefix="/api", tags=["card"])


def _public_base(request: Request) -> str:
    """Base pública del frontend para el enlace del QR. Prioridad: HAMPIQ_PUBLIC_URL,
    luego el origen del Referer/Origin de la petición (sobrevive al proxy de Vite y
    al túnel), y por último localhost del dev server."""
    if config.PUBLIC_URL:
        return config.PUBLIC_URL.rstrip("/")
    ref = request.headers.get("referer") or request.headers.get("origin")
    if ref:
        p = urlparse(ref)
        if p.scheme in ("http", "https") and p.netloc:
            return f"{p.scheme}://{p.netloc}"
    return "http://localhost:5174"


@router.get("/card/qr")
def card_qr(request: Request, user: models.User = Depends(require_role("paciente")), db: Session = Depends(get_db)):
    v = db.query(models.Vitals).filter(models.Vitals.patient_dni == user.dni).first()
    if not v or not v.emergency_code:
        raise HTTPException(status_code=404, detail="Aún no tienes un código de emergencia asignado.")
    url = f"{_public_base(request)}/?emg={v.emergency_code}"
    return {"code": v.emergency_code, "url": url, "qr": qr_data_uri(url)}
