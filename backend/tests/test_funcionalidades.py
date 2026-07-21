"""Pruebas de las funcionalidades que la UI ofrecía como stubs y ahora funcionan de
verdad: preferencias de notificación persistentes, baja de cuenta (autogestión con
invalidación de sesión) y administración real (revocar tokens, (des)habilitar usuarios).

Cada prueba deja el estado como lo encontró (reactiva lo que desactiva) para no
interferir con las demás, ya que el esquema/seed se comparte en la sesión de pruebas.
"""


def _login(client, dni, pw):
    r = client.post("/api/auth/login", json={"dni": dni, "password": pw})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def _h(token):
    return {"Authorization": f"Bearer {token}"}


def _register_or_login(client, dni, correo, pw):
    r = client.post("/api/auth/register", json={"dni": dni, "correo": correo, "telefono": "987654321", "password": pw})
    return r.json()["token"] if r.status_code == 200 else _login(client, dni, pw)


# --------------------------------------------------------------------------- #
# Preferencias de notificación: se persisten y se leen de vuelta en /me
# --------------------------------------------------------------------------- #
def test_notificaciones_persisten(client):
    tok = _login(client, "45872136", "hampiq123")
    me = client.get("/api/me", headers=_h(tok)).json()
    assert {"notifEmail", "notifSMS", "notifPush", "activo"} <= set(me)

    r = client.post("/api/account/notifications", headers=_h(tok), json={"email": False, "sms": True, "push": True})
    assert r.status_code == 200
    assert r.json()["notifEmail"] is False and r.json()["notifPush"] is True

    me2 = client.get("/api/me", headers=_h(tok)).json()
    assert me2["notifEmail"] is False and me2["notifPush"] is True

    # restaura los valores por defecto
    client.post("/api/account/notifications", headers=_h(tok), json={"email": True, "sms": True, "push": False})


# --------------------------------------------------------------------------- #
# Baja de cuenta: exige contraseña, mata la sesión y bloquea el login
# --------------------------------------------------------------------------- #
def test_desactivar_cuenta_bloquea_login_y_mata_sesion(client):
    tok = _register_or_login(client, "70112233", "lucia@correo.com", "claveSegura9")

    # contraseña incorrecta -> 400 (no desactiva)
    assert client.post("/api/account/deactivate", headers=_h(tok), json={"password": "mala"}).status_code == 400
    # contraseña correcta -> 200
    assert client.post("/api/account/deactivate", headers=_h(tok), json={"password": "claveSegura9"}).status_code == 200
    # la sesión en curso muere de inmediato
    assert client.get("/api/me", headers=_h(tok)).status_code == 401
    # ya no puede iniciar sesión (403 tras verificar la contraseña; no filtra ante credenciales malas)
    assert client.post("/api/auth/login", json={"dni": "70112233", "password": "claveSegura9"}).status_code == 403

    # un admin la reactiva -> vuelve a poder entrar (restaura el estado para otras pruebas)
    admin = _login(client, "10000001", "admin123")
    assert client.post("/api/admin/users/70112233/toggle-active", headers=_h(admin)).status_code == 200
    assert client.post("/api/auth/login", json={"dni": "70112233", "password": "claveSegura9"}).status_code == 200


# --------------------------------------------------------------------------- #
# Admin: habilitar/deshabilitar cuentas (con protección de auto-bloqueo)
# --------------------------------------------------------------------------- #
def test_admin_toggle_usuario(client):
    admin = _login(client, "10000001", "admin123")

    # el admin no puede desactivarse a sí mismo
    assert client.post("/api/admin/users/10000001/toggle-active", headers=_h(admin)).status_code == 400

    # deshabilita al médico -> ya no puede iniciar sesión
    r = client.post("/api/admin/users/40221785/toggle-active", headers=_h(admin))
    assert r.status_code == 200 and r.json()["activo"] is False
    assert client.post("/api/auth/login", json={"dni": "40221785", "password": "medico123"}).status_code == 403

    # reactiva -> vuelve a entrar (restaura el estado)
    r = client.post("/api/admin/users/40221785/toggle-active", headers=_h(admin))
    assert r.status_code == 200 and r.json()["activo"] is True
    assert client.post("/api/auth/login", json={"dni": "40221785", "password": "medico123"}).status_code == 200


# --------------------------------------------------------------------------- #
# Admin: puede revocar cualquier token del sistema
# --------------------------------------------------------------------------- #
def test_admin_revoca_token(client):
    pac = _login(client, "45872136", "hampiq123")
    code = client.post("/api/tokens", headers=_h(pac), json={"duration": 15, "uses": 1}).json()["code"]

    admin = _login(client, "10000001", "admin123")
    r = client.post(f"/api/admin/tokens/{code}/revoke", headers=_h(admin))
    assert r.status_code == 200 and r.json()["status"] == "revocada"

    # un médico ya no puede validar el token revocado
    med = _login(client, "40221785", "medico123")
    assert client.post("/api/access/validate", headers=_h(med), json={"code": code}).status_code == 403


# --------------------------------------------------------------------------- #
# Autorización: un no-admin no llega a los endpoints de administración
# --------------------------------------------------------------------------- #
def test_no_admin_no_accede_a_administracion(client):
    pac = _login(client, "45872136", "hampiq123")
    assert client.post("/api/admin/users/40221785/toggle-active", headers=_h(pac)).status_code == 403
    assert client.post("/api/admin/tokens/HMPQ-XXXX-XXXX/revoke", headers=_h(pac)).status_code == 403
