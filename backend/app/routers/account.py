"""Autogestión de la cuenta del usuario autenticado (cambio de contraseña)."""
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db
from ..deps import get_current_user
from ..security import hash_password, verify_password
from ..util import now_utc

router = APIRouter(prefix="/api", tags=["account"])


@router.post("/account/password")
def change_password(body: schemas.PasswordChangeRequest, request: Request, user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(body.actual, user.password_hash):
        raise HTTPException(status_code=400, detail="La contraseña actual no es correcta.")
    if len(body.nueva) < 8:
        raise HTTPException(status_code=400, detail="La nueva contraseña debe tener al menos 8 caracteres.")
    if body.nueva == body.actual:
        raise HTTPException(status_code=400, detail="La nueva contraseña debe ser distinta de la actual.")
    user.password_hash = hash_password(body.nueva)
    db.add(models.AuditEntry(
        ts=now_utc(), patient_dni=user.dni if user.role == "paciente" else None,
        actor=f"{user.nombres} {user.apellidos}", actor_dni=user.dni, rol=user.role,
        accion="Cambió su contraseña", ref="—",
        ip=request.client.host if request.client else None, disp="Web · Hampiq",
    ))
    db.commit()
    return {"ok": True}
