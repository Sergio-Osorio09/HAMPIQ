"""Gestión de MFA (TOTP) del usuario autenticado: enrolar, confirmar y desactivar."""
import base64
import io

import qrcode

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import mfa, models, schemas
from ..database import get_db
from ..deps import get_current_user

router = APIRouter(prefix="/api", tags=["mfa"])


def _qr_data_uri(uri: str) -> str:
    img = qrcode.make(uri)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


@router.post("/mfa/enroll")
def enroll(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Genera un secreto TOTP (aún sin activar) y devuelve el QR para escanear."""
    secret = mfa.new_secret()
    user.mfa_secret = secret
    user.mfa_enabled = False  # no se activa hasta confirmar un código
    db.commit()
    uri = mfa.provisioning_uri(secret, user.dni)
    return {"secret": secret, "otpauthUri": uri, "qr": _qr_data_uri(uri)}


@router.post("/mfa/confirm")
def confirm(body: schemas.MfaConfirmRequest, user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Activa MFA tras verificar el primer código de 6 dígitos de la app."""
    if not user.mfa_secret:
        raise HTTPException(status_code=400, detail="Primero inicia el enrolamiento de MFA.")
    if not mfa.verify_code(user.mfa_secret, body.code):
        raise HTTPException(status_code=400, detail="Código incorrecto. Revisa la hora del dispositivo e inténtalo otra vez.")
    user.mfa_enabled = True
    db.commit()
    return {"mfaEnabled": True}


@router.post("/mfa/disable")
def disable(body: schemas.MfaConfirmRequest, user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Desactiva MFA (exige un código válido para evitar apagados no autorizados)."""
    if not user.mfa_enabled:
        return {"mfaEnabled": False}
    if not mfa.verify_code(user.mfa_secret, body.code):
        raise HTTPException(status_code=400, detail="Código incorrecto.")
    user.mfa_enabled = False
    user.mfa_secret = None
    db.commit()
    return {"mfaEnabled": False}
