"""Pruebas del avance: logout que invalida el JWT (denylist), MFA por TOTP,
multi-paciente (el médico atiende al paciente de su token) y degradación de Redis."""
import pyotp


def _login(client, dni, pw):
    r = client.post("/api/auth/login", json={"dni": dni, "password": pw})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def _h(token):
    return {"Authorization": f"Bearer {token}"}


# --------------------------------------------------------------------------- #
# BUG-001 · Logout invalida el token en el servidor (denylist por jti)
# --------------------------------------------------------------------------- #
def test_logout_invalida_el_token(client):
    tok = _login(client, "45872136", "hampiq123")
    assert client.get("/api/me", headers=_h(tok)).status_code == 200
    assert client.post("/api/auth/logout", headers=_h(tok)).status_code == 200
    # El MISMO token ya no sirve, aunque no haya expirado.
    assert client.get("/api/me", headers=_h(tok)).status_code == 401


# --------------------------------------------------------------------------- #
# BUG-003 · MFA real por TOTP: enrolar, confirmar y login en dos pasos
# --------------------------------------------------------------------------- #
def test_mfa_totp_flujo_completo(client):
    # Paciente nuevo (DNI 08456712, sin cuenta previa) para no afectar a otros tests.
    reg = client.post("/api/auth/register", json={
        "dni": "08456712", "correo": "pedro@correo.com", "telefono": "987654321", "password": "claveSegura9"})
    assert reg.status_code == 200, reg.text
    tok = reg.json()["token"]

    enroll = client.post("/api/mfa/enroll", headers=_h(tok))
    assert enroll.status_code == 200
    secret = enroll.json()["secret"]
    assert enroll.json()["qr"].startswith("data:image/png;base64,")

    totp = pyotp.TOTP(secret)
    # Confirmar activa MFA.
    assert client.post("/api/mfa/confirm", headers=_h(tok), json={"code": totp.now()}).status_code == 200

    # Ahora el login normal NO entrega sesión: pide segundo factor.
    r = client.post("/api/auth/login", json={"dni": "08456712", "password": "claveSegura9"})
    assert r.status_code == 200 and r.json().get("mfaRequired") is True
    challenge = r.json()["challenge"]
    assert "token" not in r.json()

    # Código incorrecto → 401.
    assert client.post("/api/auth/login/mfa", json={"challenge": challenge, "code": "000000"}).status_code == 401
    # Código correcto → sesión.
    ok = client.post("/api/auth/login/mfa", json={"challenge": challenge, "code": totp.now()})
    assert ok.status_code == 200 and "token" in ok.json()


# --------------------------------------------------------------------------- #
# Multi-paciente: el médico atiende al paciente del token que valida
# --------------------------------------------------------------------------- #
def test_medico_atiende_al_paciente_de_su_token(client):
    med = _login(client, "40221785", "medico123")
    # Token sembrado del paciente B (Rosa, DNI 72645108).
    g = client.post("/api/access/validate", headers=_h(med), json={"code": "HMPQ-4T7N-1B9C"})
    assert g.status_code == 200, g.text
    assert g.json()["patientDni"] == "72645108"
    assert "Rosa" in g.json()["patient"]["nombre"]

    # El historial y las vitales que ve el médico son los de B, no los de Juan.
    hist = client.get("/api/history", headers=_h(med)).json()
    assert hist and all(e["id"].startswith(("rq", "x")) for e in hist)
    vit = client.get("/api/vitals", headers=_h(med)).json()
    assert vit["sangre"].startswith("A+")


def test_paciente_extra_ve_su_propio_historial(client):
    b = _login(client, "72645108", "rosa12345")
    hist = client.get("/api/history", headers=_h(b)).json()
    assert len(hist) >= 2
    assert client.get("/api/vitals", headers=_h(b)).json()["sangre"].startswith("A+")


# --------------------------------------------------------------------------- #
# Redis: las funciones degradan sin romper si no está disponible
# --------------------------------------------------------------------------- #
def test_redis_token_expired_es_seguro_por_defecto():
    from app.redis_client import redis_token_expired
    # Un código no registrado nunca se considera expirado por Redis (BD manda).
    assert redis_token_expired("HMPQ-NADA-NADA") is False
