"""Pruebas del QR real de la tarjeta de emergencia (GET /card/qr):
solo el paciente dueño lo obtiene, el PNG es un data URI válido y el enlace
codificado apunta a la pantalla de Emergencia con el código incrustado."""


def _login(client, dni, pw):
    r = client.post("/api/auth/login", json={"dni": dni, "password": pw})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def _h(token):
    return {"Authorization": f"Bearer {token}"}


def test_paciente_obtiene_qr_valido(client):
    tok = _login(client, "45872136", "hampiq123")
    # el código de emergencia real del paciente (lo expone su propio /vitals)
    code = client.get("/api/vitals", headers=_h(tok)).json()["emergencyCode"]

    r = client.get("/api/card/qr", headers=_h(tok))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["code"] == code
    assert body["qr"].startswith("data:image/png;base64,")
    assert len(body["qr"]) > 200  # un PNG de QR real, no un placeholder
    # el enlace lleva a Emergencia con el código para autovalidar al escanear
    assert body["url"].endswith(f"/?emg={code}")


def test_qr_es_solo_del_paciente(client):
    # un médico no tiene tarjeta de emergencia propia -> 403 (require_role paciente)
    med = _login(client, "40221785", "medico123")
    assert client.get("/api/card/qr", headers=_h(med)).status_code == 403
