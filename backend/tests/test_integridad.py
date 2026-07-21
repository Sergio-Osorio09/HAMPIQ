"""Cadena de hashes de la auditoría (anti-manipulación) y bloqueo de cuenta.

Las pruebas de manipulación editan/borran filas por SQL crudo (sin pasar por el
ORM, como haría un atacante con acceso a la BD) y restauran el estado exacto al
final para no afectar a las demás pruebas de la sesión.
"""
from datetime import timedelta

import sqlalchemy as sa

from app import models
from app.database import SessionLocal
from app.util import now_utc


def _login(client, dni, pw):
    r = client.post("/api/auth/login", json={"dni": dni, "password": pw})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def _h(token):
    return {"Authorization": f"Bearer {token}"}


def _verify(client, adm):
    r = client.get("/api/admin/audit/verify", headers=_h(adm))
    assert r.status_code == 200, r.text
    return r.json()


# --------------------------------------------------------------------------- #
# La cadena nace íntegra (incluye el seed) y crece con cada acción auditada
# --------------------------------------------------------------------------- #
def test_cadena_integra_y_crece(client):
    adm = _login(client, "10000001", "admin123")
    v1 = _verify(client, adm)
    assert v1["ok"] is True and v1["verificadas"] >= 1 and v1["rotaEnId"] is None

    # Una acción nueva (generar token) se encadena y la cadena sigue íntegra.
    pac = _login(client, "45872136", "hampiq123")
    assert client.post("/api/tokens", headers=_h(pac), json={"duration": 15, "uses": 1}).status_code == 200
    v2 = _verify(client, adm)
    assert v2["ok"] is True
    # crece al menos en 2: el token generado + la entrada de la verificación v1
    assert v2["verificadas"] >= v1["verificadas"] + 2

    # Un no-admin no puede verificar.
    assert client.get("/api/admin/audit/verify", headers=_h(pac)).status_code == 403


# --------------------------------------------------------------------------- #
# Editar una entrada (SQL directo) rompe la cadena y se señala la fila exacta
# --------------------------------------------------------------------------- #
def test_edicion_rompe_la_cadena(client):
    adm = _login(client, "10000001", "admin123")
    db = SessionLocal()
    try:
        fila = (db.query(models.AuditEntry)
                .filter(models.AuditEntry.entry_hash.isnot(None))
                .order_by(models.AuditEntry.id.asc()).first())
        original = fila.accion
        db.execute(sa.text("UPDATE auditoria SET accion = :a WHERE id = :i"),
                   {"a": "ACCION FALSIFICADA", "i": fila.id})
        db.commit()

        v = _verify(client, adm)
        assert v["ok"] is False and v["rotaEnId"] == fila.id
        assert "edición" in v["motivo"]

        # Restaurado el contenido original, la cadena vuelve a ser válida.
        db.execute(sa.text("UPDATE auditoria SET accion = :a WHERE id = :i"),
                   {"a": original, "i": fila.id})
        db.commit()
    finally:
        db.close()
    assert _verify(client, adm)["ok"] is True


# --------------------------------------------------------------------------- #
# Borrar una entrada intermedia rompe el enlace de la siguiente
# --------------------------------------------------------------------------- #
def test_borrado_rompe_la_cadena(client):
    adm = _login(client, "10000001", "admin123")
    db = SessionLocal()
    try:
        ids = [r[0] for r in db.execute(sa.text(
            "SELECT id FROM auditoria WHERE entry_hash IS NOT NULL ORDER BY id ASC")).fetchall()]
        assert len(ids) >= 3
        victima = ids[1]  # una fila del medio (borrar la última no rompe enlaces)
        # Copia cruda y exacta (los valores tal como están almacenados) para restaurar.
        backup = dict(db.execute(sa.text(
            "SELECT id, ts, patient_dni, actor, actor_dni, rol, accion, ref, ip, disp, prev_hash, entry_hash "
            "FROM auditoria WHERE id = :i"), {"i": victima}).mappings().first())
        db.execute(sa.text("DELETE FROM auditoria WHERE id = :i"), {"i": victima})
        db.commit()

        v = _verify(client, adm)
        assert v["ok"] is False and "anterior" in v["motivo"]

        # Restauración cruda (sin ORM: el listener no debe recalcular nada).
        db.execute(sa.text(
            "INSERT INTO auditoria (id, ts, patient_dni, actor, actor_dni, rol, accion, ref, ip, disp, prev_hash, entry_hash) "
            "VALUES (:id, :ts, :patient_dni, :actor, :actor_dni, :rol, :accion, :ref, :ip, :disp, :prev_hash, :entry_hash)"),
            backup)
        db.commit()
    finally:
        db.close()
    assert _verify(client, adm)["ok"] is True


# --------------------------------------------------------------------------- #
# Bloqueo de cuenta: 5 intentos fallidos consecutivos -> 15 min bloqueada
# --------------------------------------------------------------------------- #
def test_bloqueo_tras_intentos_fallidos(client):
    for _ in range(5):
        assert client.post("/api/auth/login", json={"dni": "61239847", "password": "incorrecta"}).status_code == 401
    # Con la contraseña CORRECTA, el dueño ve el aviso de bloqueo (403).
    r = client.post("/api/auth/login", json={"dni": "61239847", "password": "diego12345"})
    assert r.status_code == 403 and "bloqueada" in r.json()["detail"].lower()
    # Con contraseña errónea la respuesta sigue siendo el 401 genérico (anti-enumeración).
    r2 = client.post("/api/auth/login", json={"dni": "61239847", "password": "incorrecta"})
    assert r2.status_code == 401 and r2.json()["detail"] == "DNI o contraseña incorrectos."

    # Vencido el bloqueo (se simula en BD), el login funciona y limpia contadores.
    db = SessionLocal()
    try:
        u = db.query(models.User).filter(models.User.dni == "61239847").first()
        u.locked_until = now_utc() - timedelta(minutes=1)
        db.commit()
    finally:
        db.close()
    assert client.post("/api/auth/login", json={"dni": "61239847", "password": "diego12345"}).status_code == 200
    db = SessionLocal()
    try:
        u = db.query(models.User).filter(models.User.dni == "61239847").first()
        assert (u.failed_logins or 0) == 0 and u.locked_until is None
    finally:
        db.close()


def test_login_valido_reinicia_el_contador(client):
    # 4 fallos + 1 éxito, dos veces: nunca llega al umbral de 5 consecutivos.
    for _ in range(2):
        for _ in range(4):
            client.post("/api/auth/login", json={"dni": "72645108", "password": "mala"})
        assert client.post("/api/auth/login", json={"dni": "72645108", "password": "rosa12345"}).status_code == 200
