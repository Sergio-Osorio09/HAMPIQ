"""Cadena de hashes de la auditoría (anti-manipulación).

La promesa central de Hampiq es una «auditoría inmutable», pero una tabla
append-only sigue siendo editable a nivel de BD. Este módulo la hace
*verificable*: cada entrada guarda `entry_hash = SHA-256(prev_hash | campos)`,
donde `prev_hash` es el hash de la entrada anterior (por id). Editar, borrar o
insertar filas fuera de secuencia rompe la cadena, y `verify_chain()` señala
la primera fila inconsistente.

El encadenado se aplica con un listener `before_insert` de SQLAlchemy, así
TODA inserción de AuditEntry (routers, seed, futuras) queda encadenada sin
tocar los puntos de llamada. Dentro de un mismo flush los INSERT se ejecutan
en orden, por lo que la consulta del «último hash» sobre la misma conexión ve
las filas ya insertadas de la transacción en curso.

Las filas creadas antes de esta función tienen hash NULL («legado»): la cadena
empieza en la primera fila con hash y las legadas solo se cuentan.
"""
import hashlib
from datetime import datetime
from weakref import WeakKeyDictionary

from sqlalchemy import event, select

from . import models
from .util import now_utc

GENESIS = "0" * 64

# Último hash calculado por transacción. Necesario porque SQLAlchemy agrupa los
# INSERT de un mismo flush (dispara todos los before_insert y luego ejecuta el
# lote): sin esto, varias auditorías del mismo flush leerían el mismo «último
# hash» de la BD y la cadena saldría con enlaces duplicados. Claveado por el
# objeto-transacción (WeakKeyDictionary: se limpia solo al morir la transacción,
# y un rollback descarta el caché junto con sus filas).
_tx_last: "WeakKeyDictionary" = WeakKeyDictionary()


def _canon_ts(ts: datetime | None) -> str:
    """Timestamp canónico: naive (UTC) y en segundos, estable entre la escritura
    y la relectura tanto en SQLite (naive) como en Postgres (aware)."""
    if ts is None:
        return ""
    return ts.replace(tzinfo=None).isoformat(sep=" ", timespec="seconds")


def canonical(e: models.AuditEntry) -> str:
    """Serialización determinista de los campos protegidos por el hash."""
    return "|".join([
        _canon_ts(e.ts), e.patient_dni or "", e.actor or "", e.actor_dni or "",
        e.rol or "", e.accion or "", e.ref or "", e.ip or "", e.disp or "",
    ])


def compute_hash(prev_hash: str, e: models.AuditEntry) -> str:
    return hashlib.sha256(f"{prev_hash}|{canonical(e)}".encode()).hexdigest()


@event.listens_for(models.AuditEntry, "before_insert")
def _chain_on_insert(mapper, connection, target: models.AuditEntry) -> None:
    # El hash cubre el ts, así que debe estar fijado antes de insertar (no
    # dejarlo al server_default, que se resolvería después).
    if target.ts is None:
        target.ts = now_utc()
    tx = connection.get_transaction()
    prev = _tx_last.get(tx) if tx is not None else None
    if prev is None:
        # with_for_update: en Postgres serializa a los escritores concurrentes de la
        # cadena (evita dos colas con el mismo prev); SQLite lo ignora (un solo escritor).
        row = connection.execute(
            select(models.AuditEntry.entry_hash)
            .order_by(models.AuditEntry.id.desc()).limit(1).with_for_update()
        ).first()
        prev = row[0] if row and row[0] else GENESIS
    target.prev_hash = prev
    target.entry_hash = compute_hash(prev, target)
    if tx is not None:
        _tx_last[tx] = target.entry_hash


def verify_chain(db) -> dict:
    """Recorre la auditoría completa en orden de inserción y verifica la cadena.

    Devuelve: ok (bool), total, verificadas, legado (filas pre-cadena) y, si la
    cadena está rota, el id de la primera fila inconsistente y el motivo.
    """
    entries = db.query(models.AuditEntry).order_by(models.AuditEntry.id.asc()).all()
    prev = GENESIS
    verificadas = 0
    legado = 0
    chain_started = False
    for e in entries:
        if e.entry_hash is None:
            if chain_started:
                # Una fila sin hash DESPUÉS de iniciada la cadena = inserción manual.
                return {"ok": False, "total": len(entries), "verificadas": verificadas,
                        "legado": legado, "rotaEnId": e.id, "motivo": "Entrada sin hash posterior al inicio de la cadena."}
            legado += 1
            continue
        chain_started = True
        if e.prev_hash != prev:
            return {"ok": False, "total": len(entries), "verificadas": verificadas,
                    "legado": legado, "rotaEnId": e.id, "motivo": "El enlace con la entrada anterior no coincide (posible borrado o inserción)."}
        if compute_hash(prev, e) != e.entry_hash:
            return {"ok": False, "total": len(entries), "verificadas": verificadas,
                    "legado": legado, "rotaEnId": e.id, "motivo": "El contenido de la entrada no coincide con su hash (posible edición)."}
        prev = e.entry_hash
        verificadas += 1
    return {"ok": True, "total": len(entries), "verificadas": verificadas, "legado": legado,
            "rotaEnId": None, "motivo": None}
