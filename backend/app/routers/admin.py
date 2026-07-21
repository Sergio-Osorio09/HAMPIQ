from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from .. import models, serializers
from ..database import get_db
from ..deps import require_role
from ..util import now_utc

router = APIRouter(prefix="/api/admin", tags=["admin"])


def _ip(request: Request) -> str | None:
    return request.client.host if request.client else None


@router.get("/users")
def users(user: models.User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    return [serializers.user_out(u) for u in db.query(models.User).all()]


@router.get("/tokens")
def all_tokens(user: models.User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    return [serializers.token_out(t) for t in db.query(models.Token).order_by(models.Token.created_at.desc()).all()]


@router.get("/audit")
def all_audit(user: models.User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    return [serializers.audit_out(a) for a in db.query(models.AuditEntry).order_by(models.AuditEntry.ts.desc()).all()]


@router.get("/audit/verify")
def verify_audit(request: Request, user: models.User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    """Verifica la integridad de la cadena de hashes de la auditoría completa.

    La verificación misma queda auditada (y encadenada), así el registro refleja
    quién comprobó la integridad y cuándo.
    """
    from ..audit_chain import verify_chain

    result = verify_chain(db)
    estado = "íntegra" if result["ok"] else f"ROTA en id {result['rotaEnId']}"
    db.add(models.AuditEntry(
        ts=now_utc(), patient_dni=None, actor=f"{user.nombres} {user.apellidos}", actor_dni=user.dni,
        rol="admin", accion=f"Verificó la integridad de la auditoría ({estado})", ref="—",
        ip=_ip(request), disp="Web · Admin",
    ))
    db.commit()
    return result


@router.post("/tokens/{code}/revoke")
def admin_revoke_token(code: str, request: Request, user: models.User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    """El admin puede revocar cualquier token del sistema (no solo los propios)."""
    t = db.query(models.Token).filter(models.Token.code == code).first()
    if not t:
        raise HTTPException(status_code=404, detail="Token no encontrado.")
    t.status = "revocada"
    db.add(models.AuditEntry(
        ts=now_utc(), patient_dni=t.patient_dni, actor=f"{user.nombres} {user.apellidos}", actor_dni=user.dni,
        rol="admin", accion="Revocó token médico (administración)", ref=code, ip=_ip(request), disp="Web · Admin",
    ))
    db.commit()
    db.refresh(t)
    return serializers.token_out(t)


@router.post("/users/{dni}/toggle-active")
def admin_toggle_user(dni: str, request: Request, user: models.User = Depends(require_role("admin")), db: Session = Depends(get_db)):
    """Habilita/deshabilita una cuenta. Un admin no puede deshabilitarse a sí mismo
    (evita quedar bloqueado). Al deshabilitar, la sesión del usuario muere en su
    siguiente petición (ver `get_current_user`)."""
    if dni == user.dni:
        raise HTTPException(status_code=400, detail="No puedes desactivar tu propia cuenta de administrador.")
    target = db.query(models.User).filter(models.User.dni == dni).first()
    if not target:
        raise HTTPException(status_code=404, detail="Usuario no encontrado.")
    target.activo = not target.activo
    accion = "Reactivó una cuenta de usuario" if target.activo else "Desactivó una cuenta de usuario"
    db.add(models.AuditEntry(
        ts=now_utc(), patient_dni=None, actor=f"{user.nombres} {user.apellidos}", actor_dni=user.dni,
        rol="admin", accion=accion, ref=f"DNI {dni}", ip=_ip(request), disp="Web · Admin",
    ))
    db.commit()
    db.refresh(target)
    return serializers.user_out(target)
