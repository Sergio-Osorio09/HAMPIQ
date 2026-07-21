"""Entidades persistentes de Hampiq (DAS §8 — Vista de Datos)."""
from sqlalchemy import JSON, Boolean, Column, DateTime, Float, Integer, String, Text
from sqlalchemy.sql import func

from .database import Base


class User(Base):
    __tablename__ = "usuarios"
    id = Column(Integer, primary_key=True)
    dni = Column(String(8), unique=True, nullable=False, index=True)
    password_hash = Column(String, nullable=False)
    role = Column(String, nullable=False)  # paciente | medico | admin
    nombres = Column(String, nullable=False)
    apellidos = Column(String, nullable=False)
    extra = Column(String, nullable=True)  # colegiatura para médicos
    correo = Column(String, nullable=True)
    telefono = Column(String, nullable=True)
    direccion = Column(String, nullable=True)
    # MFA (TOTP): el secreto se guarda cifrable en producción; aquí en claro (demo local).
    mfa_secret = Column(String, nullable=True)
    mfa_enabled = Column(Boolean, default=False, nullable=False)
    # Preferencias de notificación (persistidas; antes eran solo un toggle de UI).
    notif_email = Column(Boolean, default=True, nullable=False)
    notif_sms = Column(Boolean, default=True, nullable=False)
    notif_push = Column(Boolean, default=False, nullable=False)
    # Cuenta activa; al desactivarla (por el usuario o un admin) no puede iniciar sesión.
    activo = Column(Boolean, default=True, nullable=False)
    # Bloqueo temporal por fuerza bruta: intentos fallidos consecutivos y fin del bloqueo.
    failed_logins = Column(Integer, default=0, nullable=False)
    locked_until = Column(DateTime(timezone=True), nullable=True)
    # Correo verificado. Default del ORM False (los registros NUEVOS deben verificar);
    # la migración usa DEFAULT TRUE (las cuentas ya existentes se dan por verificadas).
    correo_verificado = Column(Boolean, default=False, nullable=False)


class ReniecRecord(Base):
    __tablename__ = "reniec"
    dni = Column(String(8), primary_key=True)
    nombres = Column(String, nullable=False)
    apellidos = Column(String, nullable=False)
    nacimiento = Column(String, nullable=False)
    sexo = Column(String, nullable=False)


class Vitals(Base):
    __tablename__ = "datos_vitales"
    id = Column(Integer, primary_key=True)
    patient_dni = Column(String(8), index=True, nullable=False)
    sangre = Column(String, nullable=False)
    alergias = Column(JSON, nullable=False)
    enfermedades = Column(JSON, nullable=False)
    medicacion = Column(JSON, nullable=False)
    contacto = Column(JSON, nullable=False)  # {nombre, relacion, telefono}
    emergency_code = Column(String, index=True, nullable=True)  # código QR aleatorio del paciente


class Token(Base):
    __tablename__ = "tokens_acceso"
    id = Column(Integer, primary_key=True)
    code = Column(String, unique=True, index=True, nullable=False)
    patient_dni = Column(String(8), index=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    expires_at = Column(DateTime(timezone=True), nullable=False)
    duration_min = Column(Integer, nullable=False)
    uses = Column(Integer, nullable=False)
    uses_left = Column(Integer, nullable=False)
    status = Column(String, nullable=False)  # activa | expirada | agotada | revocada
    medico = Column(String, nullable=True)


class AuditEntry(Base):
    """Registro inmutable (append-only): nunca se edita ni se borra.

    Anti-manipulación: cada entrada se encadena a la anterior con SHA-256
    (`entry_hash = H(prev_hash | campos)`, calculado en app/audit_chain.py al
    insertar). Editar o borrar una entrada rompe la cadena y lo detecta
    GET /admin/audit/verify. Las filas anteriores a esta función quedan con
    hash NULL («legado») y la cadena comienza en la primera fila con hash.
    """
    __tablename__ = "auditoria"
    id = Column(Integer, primary_key=True)
    ts = Column(DateTime(timezone=True), server_default=func.now(), index=True)
    patient_dni = Column(String(8), index=True, nullable=True)  # historial afectado
    actor = Column(String, nullable=False)
    actor_dni = Column(String(8), nullable=True)
    rol = Column(String, nullable=False)  # medico | emergencia | paciente
    accion = Column(String, nullable=False)
    ref = Column(String, nullable=True)
    ip = Column(String, nullable=True)
    disp = Column(String, nullable=True)
    prev_hash = Column(String(64), nullable=True)
    entry_hash = Column(String(64), nullable=True, index=True)


class ClinicalEvent(Base):
    __tablename__ = "eventos_clinicos"
    id = Column(String, primary_key=True)
    patient_dni = Column(String(8), index=True, nullable=False)
    ts = Column(String, nullable=False)  # fecha ISO (YYYY-MM-DD)
    tipo = Column(String, nullable=False)
    titulo = Column(String, nullable=False)
    medico = Column(String, nullable=False)
    colegiatura = Column(String, nullable=True)
    especialidad = Column(String, nullable=True)
    estab = Column(String, nullable=True)
    sev = Column(String, nullable=True)
    motivo = Column(Text, nullable=True)
    diagnostico = Column(Text, nullable=True)
    examen = Column(Text, nullable=True)
    signos = Column(JSON, nullable=True)
    medicamentos = Column(JSON, nullable=True)
    indicaciones = Column(Text, nullable=True)
    estudios = Column(JSON, nullable=True)
    nuevo = Column(Boolean, default=False)
    created_ts = Column(Float, nullable=False, default=0.0)  # orden de inserción
    deleted_at = Column(DateTime(timezone=True), nullable=True)  # borrado lógico


class Receta(Base):
    __tablename__ = "recetas"
    id = Column(String, primary_key=True)
    patient_dni = Column(String(8), index=True, nullable=False)
    ts = Column(String, nullable=False)
    paciente = Column(String, nullable=False)
    medico = Column(String, nullable=False)
    estado = Column(String, nullable=False)  # Vigente | Vencida
    items = Column(JSON, nullable=False)  # [{nombre, dosis, duracion}]
    nuevo = Column(Boolean, default=False)
    created_ts = Column(Float, nullable=False, default=0.0)


class PendingStudy(Base):
    __tablename__ = "solicitudes_estudio"
    id = Column(String, primary_key=True)
    patient_dni = Column(String(8), index=True, nullable=False)
    ts = Column(String, nullable=False)
    tipo = Column(String, nullable=False)
    nombre = Column(String, nullable=False)
    indicacion = Column(String, nullable=True)
    medico = Column(String, nullable=False)
    estado = Column(String, nullable=False)  # Pendiente
    created_ts = Column(Float, nullable=False, default=0.0)


class SessionDevice(Base):
    __tablename__ = "sesiones"
    id = Column(String, primary_key=True)
    user_dni = Column(String(8), index=True, nullable=False)
    disp = Column(String, nullable=False)
    ip = Column(String, nullable=True)
    lugar = Column(String, nullable=True)
    actual = Column(Boolean, default=False)
    ultimo = Column(String, nullable=True)


class TokenDenylist(Base):
    """JTIs de JWT invalidados por «cerrar sesión» (logout server-side).

    El JWT es stateless; para que «Cerrar sesión» invalide de verdad el token
    (y no siga válido hasta `exp`), su `jti` se inserta aquí y `get_current_user`
    rechaza cualquier token cuyo `jti` esté en esta lista. Los `jti` vencidos se
    purgan de forma perezosa (su `exp` ya pasó, el token no serviría igualmente).
    """
    __tablename__ = "jwt_denylist"
    jti = Column(String, primary_key=True)
    exp = Column(DateTime(timezone=True), nullable=False)


class EmailVerification(Base):
    """Código de verificación de correo (6 dígitos, hasheado, TTL corto, un uso)."""
    __tablename__ = "verificaciones_correo"
    id = Column(Integer, primary_key=True)
    user_dni = Column(String(8), index=True, nullable=False)
    code_hash = Column(String, index=True, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    used = Column(Boolean, default=False, nullable=False)


class PasswordReset(Base):
    """Código de restablecimiento de contraseña (CU: recuperar acceso).

    Se guarda solo el hash SHA-256 del código (si la BD se filtra, los códigos
    vigentes no sirven). TTL corto y un solo uso; al emitir uno nuevo se
    invalidan los pendientes del mismo usuario.
    """
    __tablename__ = "restablecimientos_password"
    id = Column(Integer, primary_key=True)
    user_dni = Column(String(8), index=True, nullable=False)
    token_hash = Column(String, unique=True, index=True, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    used = Column(Boolean, default=False, nullable=False)


class Grant(Base):
    """Concesión de acceso al historial que un token médico habilita.

    La crea `/access/validate` al validar un token; vence cuando vence el token.
    Las lecturas/escrituras del historial por parte del médico exigen una
    concesión vigente (regla de negocio: el médico solo accede con token vigente).
    """
    __tablename__ = "concesiones_acceso"
    id = Column(Integer, primary_key=True)
    medico_dni = Column(String(8), index=True, nullable=False)
    patient_dni = Column(String(8), index=True, nullable=False)
    token_code = Column(String, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
