import time

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from .. import data, models, schemas, serializers
from ..database import get_db
from ..deps import get_current_user, require_role
from ..util import now_utc, today_iso

router = APIRouter(prefix="/api", tags=["clinical"])


def _active_grant(user: models.User, db: Session):
    """Concesión vigente MÁS RECIENTE del médico (sobre cualquier paciente): define
    a qué paciente está atendiendo ahora (el del último token que validó)."""
    return (
        db.query(models.Grant)
        .filter(
            models.Grant.medico_dni == user.dni,
            models.Grant.expires_at > now_utc(),
        )
        .order_by(models.Grant.created_at.desc())
        .first()
    )


def _patient_for(user: models.User, db: Session) -> str:
    """Paciente: sus propios datos. Admin: paciente de referencia (supervisión).
    Médico: el paciente de su concesión vigente (o 403 si no tiene ninguna)."""
    if user.role == "paciente":
        return user.dni
    if user.role == "admin":
        return data.PATIENT_DNI
    grant = _active_grant(user, db)
    if not grant:
        raise HTTPException(status_code=403, detail="Necesitas un token vigente del paciente para acceder a sus datos.")
    return grant.patient_dni


def _history_patient(user: models.User, db: Session) -> str:
    return _patient_for(user, db)


def _require_grant(user: models.User, db: Session) -> str:
    """Exige concesión vigente y devuelve el DNI del paciente atendido."""
    grant = _active_grant(user, db)
    if not grant:
        raise HTTPException(status_code=403, detail="Token de acceso expirado o ausente. Valida un token vigente del paciente.")
    return grant.patient_dni


def _patient_name(dni: str, db: Session) -> str:
    u = db.query(models.User).filter(models.User.dni == dni).first()
    if u:
        return f"{u.nombres} {u.apellidos}"
    r = db.query(models.ReniecRecord).filter(models.ReniecRecord.dni == dni).first()
    return f"{r.nombres} {r.apellidos}" if r else "Paciente"


def _ip(request: Request) -> str | None:
    return request.client.host if request.client else None


@router.get("/vitals")
def vitals(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    v = db.query(models.Vitals).filter(models.Vitals.patient_dni == _patient_for(user, db)).first()
    if not v:
        raise HTTPException(status_code=404, detail="Sin datos vitales")
    out = serializers.vitals_out(v)
    if user.role == "paciente":
        out["emergencyCode"] = v.emergency_code  # solo el dueño ve su código de emergencia
    return out


@router.get("/history")
def history(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    evs = (
        db.query(models.ClinicalEvent)
        .filter(models.ClinicalEvent.patient_dni == _history_patient(user, db), models.ClinicalEvent.deleted_at.is_(None))
        .order_by(models.ClinicalEvent.created_ts.desc())
        .all()
    )
    return [serializers.event_out(e) for e in evs]


@router.post("/history")
def add_note(body: schemas.NoteCreate, request: Request, user: models.User = Depends(require_role("medico")), db: Session = Depends(get_db)):
    pdni = _require_grant(user, db)
    if not body.titulo.strip() or not body.diagnostico.strip():
        raise HTTPException(status_code=400, detail="Completa al menos el título y el diagnóstico.")
    now = time.time()
    med = f"{user.nombres} {user.apellidos}"
    ev = models.ClinicalEvent(
        id="x" + str(int(now * 1000)), patient_dni=pdni, ts=today_iso(), tipo=body.tipo,
        titulo=body.titulo.strip(), medico=med, colegiatura=user.extra or "CMP 58213", especialidad="Neumología",
        estab="Hospital Nacional Arzobispo Loayza", sev="Leve",
        motivo="Registro clínico generado durante el acceso autorizado por token.", diagnostico=body.diagnostico.strip(),
        examen="—", signos={"pa": "—", "fc": "—", "fr": "—", "temp": "—", "sat": "—", "peso": "—", "talla": "—", "imc": "—"},
        medicamentos=[], indicaciones=body.indicaciones.strip() or "Sin indicaciones adicionales.", estudios=[],
        nuevo=True, created_ts=now,
    )
    db.add(ev)
    db.add(models.AuditEntry(ts=now_utc(), patient_dni=pdni, actor=med, actor_dni=user.dni,
                             rol="medico", accion="Registró nota clínica en el historial", ref="—", ip=_ip(request), disp="Web · Consultorio"))
    db.commit()
    db.refresh(ev)
    return serializers.event_out(ev)


@router.get("/recetas")
def list_recetas(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    rs = db.query(models.Receta).filter(models.Receta.patient_dni == _patient_for(user, db)).order_by(models.Receta.created_ts.desc()).all()
    return [serializers.receta_out(r) for r in rs]


@router.post("/recetas")
def add_receta(body: schemas.RxCreate, request: Request, user: models.User = Depends(require_role("medico")), db: Session = Depends(get_db)):
    pdni = _require_grant(user, db)
    if not body.medNombre.strip() or not body.dosis.strip():
        raise HTTPException(status_code=400, detail="Indica el medicamento y la dosis.")
    now = time.time()
    med = f"{user.nombres} {user.apellidos}"
    r = models.Receta(
        id="rx" + str(int(now * 1000)), patient_dni=pdni, ts=today_iso(),
        paciente=_patient_name(pdni, db), medico=med, estado="Vigente",
        items=[{"nombre": body.medNombre.strip(), "dosis": body.dosis.strip(), "duracion": body.duracion.strip() or "Según indicación"}],
        nuevo=True, created_ts=now,
    )
    db.add(r)
    db.add(models.AuditEntry(ts=now_utc(), patient_dni=pdni, actor=med, actor_dni=user.dni,
                             rol="medico", accion="Emitió receta electrónica", ref="—", ip=_ip(request), disp="Web · Consultorio"))
    db.commit()
    db.refresh(r)
    return serializers.receta_out(r)


@router.get("/studies")
def list_studies(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    ps = db.query(models.PendingStudy).filter(models.PendingStudy.patient_dni == _patient_for(user, db)).order_by(models.PendingStudy.created_ts.desc()).all()
    return [serializers.study_out(p) for p in ps]


@router.post("/studies")
def add_study(body: schemas.StudyCreate, request: Request, user: models.User = Depends(require_role("medico")), db: Session = Depends(get_db)):
    pdni = _require_grant(user, db)
    if not body.nombre.strip():
        raise HTTPException(status_code=400, detail="Indica el estudio a solicitar.")
    now = time.time()
    med = f"{user.nombres} {user.apellidos}"
    p = models.PendingStudy(
        id="ps" + str(int(now * 1000)), patient_dni=pdni, ts=today_iso(), tipo=body.tipo,
        nombre=body.nombre.strip(), indicacion=body.indicacion.strip(), medico=med, estado="Pendiente", created_ts=now,
    )
    db.add(p)
    db.add(models.AuditEntry(ts=now_utc(), patient_dni=pdni, actor=med, actor_dni=user.dni,
                             rol="medico", accion="Solicitó estudio: " + body.nombre.strip(), ref="—", ip=_ip(request), disp="Web · Consultorio"))
    db.commit()
    db.refresh(p)
    return serializers.study_out(p)
