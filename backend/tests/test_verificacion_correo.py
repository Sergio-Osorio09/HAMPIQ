"""Verificación de correo: los registros nuevos empiezan sin verificar, el código
demo permite confirmar, y las cuentas sembradas nacen verificadas."""
from app import config


def _login(client, dni, pw):
    r = client.post("/api/auth/login", json={"dni": dni, "password": pw})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def _h(token):
    return {"Authorization": f"Bearer {token}"}


def _register_or_login(client, dni, correo, pw):
    r = client.post("/api/auth/register", json={"dni": dni, "correo": correo, "telefono": "987654321", "password": pw})
    return r.json()["token"] if r.status_code == 200 else _login(client, dni, pw)


def test_flujo_de_verificacion(client, monkeypatch):
    monkeypatch.setattr(config, "DEMO_RESET", True)
    tok = _register_or_login(client, "70112233", "lucia@correo.com", "claveSegura9")

    me = client.get("/api/me", headers=_h(tok)).json()
    assert me["correoVerificado"] is False  # registro nuevo: sin verificar

    r = client.post("/api/account/verify-email/request", headers=_h(tok))
    assert r.status_code == 200 and "demoCode" in r.json(), r.text
    code = r.json()["demoCode"]

    # código incorrecto -> 400 y sigue sin verificar
    assert client.post("/api/account/verify-email/confirm", headers=_h(tok), json={"code": "000000"}).status_code == 400
    # código correcto -> verificado (en la respuesta y en /me)
    ok = client.post("/api/account/verify-email/confirm", headers=_h(tok), json={"code": code})
    assert ok.status_code == 200 and ok.json()["correoVerificado"] is True
    assert client.get("/api/me", headers=_h(tok)).json()["correoVerificado"] is True

    # ya verificado: una nueva solicitud lo dice sin emitir código
    r2 = client.post("/api/account/verify-email/request", headers=_h(tok))
    assert r2.status_code == 200 and r2.json().get("yaVerificado") is True


def test_codigo_anterior_queda_invalidado(client, monkeypatch):
    monkeypatch.setattr(config, "DEMO_RESET", True)
    # 08456712 fue registrado por otra suite con MFA; usamos una cuenta limpia:
    # desverificamos a Lucía directamente para reutilizarla en este caso.
    from app import models
    from app.database import SessionLocal
    db = SessionLocal()
    try:
        u = db.query(models.User).filter(models.User.dni == "70112233").first()
        u.correo_verificado = False
        db.commit()
    finally:
        db.close()

    tok = _login(client, "70112233", "claveSegura9")
    viejo = client.post("/api/account/verify-email/request", headers=_h(tok)).json()["demoCode"]
    nuevo = client.post("/api/account/verify-email/request", headers=_h(tok)).json()["demoCode"]
    # el primero quedó invalidado por el segundo
    assert client.post("/api/account/verify-email/confirm", headers=_h(tok), json={"code": viejo}).status_code == 400
    assert client.post("/api/account/verify-email/confirm", headers=_h(tok), json={"code": nuevo}).status_code == 200


def test_cuentas_sembradas_ya_verificadas(client):
    tok = _login(client, "45872136", "hampiq123")
    assert client.get("/api/me", headers=_h(tok)).json()["correoVerificado"] is True
