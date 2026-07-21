"""Pruebas de la recuperación de contraseña (POST /auth/forgot + /auth/reset):
anti-enumeración, flujo completo con la bandera demo, un solo uso, expiración
por TTL y validaciones. Cada prueba restaura el estado que toca (la contraseña
de Juan vuelve a ser la original dentro de la misma prueba)."""
import hashlib
from datetime import timedelta

from app import config, models
from app.database import SessionLocal
from app.util import now_utc


def _forgot(client, dni, correo):
    return client.post("/api/auth/forgot", json={"dni": dni, "correo": correo})


def _reset(client, token, nueva):
    return client.post("/api/auth/reset", json={"token": token, "nueva": nueva})


def _login_status(client, dni, pw):
    return client.post("/api/auth/login", json={"dni": dni, "password": pw}).status_code


# --------------------------------------------------------------------------- #
# Anti-enumeración: la respuesta no revela si la cuenta existe o el correo coincide
# --------------------------------------------------------------------------- #
def test_forgot_no_revela_cuentas(client, monkeypatch):
    monkeypatch.setattr(config, "DEMO_RESET", True)
    # DNI inexistente y correo equivocado responden 200 idéntico, sin código demo.
    r1 = _forgot(client, "99999999", "nadie@correo.com")
    r2 = _forgot(client, "45872136", "correo-equivocado@correo.com")
    assert r1.status_code == 200 and r2.status_code == 200
    assert "demoToken" not in r1.json() and "demoToken" not in r2.json()
    assert r1.json()["message"] == r2.json()["message"]


# --------------------------------------------------------------------------- #
# Flujo completo: solicitar -> restablecer -> login con la nueva -> restaurar
# --------------------------------------------------------------------------- #
def test_flujo_completo_de_recuperacion(client, monkeypatch):
    monkeypatch.setattr(config, "DEMO_RESET", True)
    r = _forgot(client, "45872136", "juan.perez@correo.com")
    assert r.status_code == 200 and "demoToken" in r.json(), r.text
    token = r.json()["demoToken"]

    # contraseña corta -> 400 (y el código sigue vigente)
    assert _reset(client, token, "corta").status_code == 400
    # restablecer con el código
    assert _reset(client, token, "nuevaClave123").status_code == 200
    # la vieja ya no sirve; la nueva sí
    assert _login_status(client, "45872136", "hampiq123") == 401
    assert _login_status(client, "45872136", "nuevaClave123") == 200
    # un código es de UN solo uso
    assert _reset(client, token, "otraClave456").status_code == 400

    # restaurar la contraseña original (otro ciclo completo de recuperación)
    r2 = _forgot(client, "45872136", "juan.perez@correo.com")
    assert _reset(client, r2.json()["demoToken"], "hampiq123").status_code == 200
    assert _login_status(client, "45872136", "hampiq123") == 200


# --------------------------------------------------------------------------- #
# Un código nuevo invalida los pendientes; un código expirado no sirve
# --------------------------------------------------------------------------- #
def test_codigo_anterior_y_expirado_no_sirven(client, monkeypatch):
    monkeypatch.setattr(config, "DEMO_RESET", True)
    viejo = _forgot(client, "45872136", "juan.perez@correo.com").json()["demoToken"]
    nuevo = _forgot(client, "45872136", "juan.perez@correo.com").json()["demoToken"]
    # el anterior quedó invalidado por la nueva solicitud
    assert _reset(client, viejo, "loQueSea123").status_code == 400

    # forzar la expiración del vigente directamente en la BD
    db = SessionLocal()
    try:
        h = hashlib.sha256(nuevo.encode()).hexdigest()
        pr = db.query(models.PasswordReset).filter(models.PasswordReset.token_hash == h).first()
        pr.expires_at = now_utc() - timedelta(minutes=1)
        db.commit()
    finally:
        db.close()
    assert _reset(client, nuevo, "loQueSea123").status_code == 400
    # la contraseña original sigue intacta
    assert _login_status(client, "45872136", "hampiq123") == 200


# --------------------------------------------------------------------------- #
# Sin la bandera demo, el código no viaja en la respuesta (solo al log/correo)
# --------------------------------------------------------------------------- #
def test_sin_demo_no_expone_el_codigo(client, monkeypatch):
    monkeypatch.setattr(config, "DEMO_RESET", False)
    r = _forgot(client, "45872136", "juan.perez@correo.com")
    assert r.status_code == 200 and "demoToken" not in r.json()
    # en la BD solo queda el hash, nunca el código en claro (sanidad del diseño)
    db = SessionLocal()
    try:
        pend = db.query(models.PasswordReset).filter(
            models.PasswordReset.user_dni == "45872136", models.PasswordReset.used.is_(False),
        ).all()
        assert pend and all(len(p.token_hash) == 64 for p in pend)  # hex de SHA-256
        # limpiar: no dejar códigos vigentes de Juan para otras pruebas
        for p in pend:
            p.used = True
        db.commit()
    finally:
        db.close()
