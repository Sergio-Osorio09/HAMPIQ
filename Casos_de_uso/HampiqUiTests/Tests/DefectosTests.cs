using FluentAssertions;
using HampiqUiTests.PageObjects;
using HampiqUiTests.Support;
using OtpNet;

namespace HampiqUiTests.Tests;

/// <summary>
/// REPORTE QA — Defectos encontrados en HAMPIQ y CORREGIDOS.
///
/// Estas pruebas se escribieron para reproducir 4 defectos (BUG-001..004): antes
/// fallaban (rojo = defecto presente). Tras el hardening del avance, ahora afirman
/// el comportamiento correcto y deben pasar (verde = defecto corregido). Se conservan
/// como pruebas de regresión. Categoría [Category("Defectos")].
/// </summary>
[TestFixture]
[Category("Defectos")]
public class DefectosTests : TestBase
{
    // Calcula un código TOTP de 6 dígitos a partir del secreto base32 (para MFA).
    private static string Totp(string secret) => new Totp(Base32Encoding.ToBytes(secret)).ComputeTotp();

    // ------------------------------------------------------------------
    // BUG-001 · Alta · Seguridad — CORREGIDO
    // «Cerrar sesión» ahora invalida el token en el servidor (logout con denylist
    // de jti + cookie de sesión HttpOnly que se limpia). Un /api/me posterior falla.
    // ------------------------------------------------------------------
    [Test]
    [Description("BUG-001 (Alta, Seguridad) CORREGIDO: tras cerrar sesión, /api/me ya no autoriza (401).")]
    public void BUG001_LogoutInvalidaLaSesionEnElServidor()
    {
        using var ctx = new UiTestContext(Settings);

        // 1) Iniciar sesión (la sesión viaja en cookie HttpOnly; JS no la ve).
        new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds)
            .IrAIniciarSesion()
            .IniciarSesion("45872136", "hampiq123")
            .EstaCargado().Should().BeTrue();

        // 2) Cerrar sesión desde la interfaz y esperar a volver a la landing.
        new PatientDashboardPage(ctx.Driver, Settings.WaitTimeoutSeconds).CerrarSesion();
        new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds).EstaCargado().Should().BeTrue();

        // 3) Con la cookie ya limpiada/invalidada, /api/me (mismo-origen, con credenciales) debe dar 401.
        var status = Convert.ToInt64(ctx.EjecutarJsAsync(
            "const cb = arguments[arguments.length - 1];" +
            "fetch('/api/me', { credentials: 'include' }).then(r => cb(r.status)).catch(() => cb(-1));"));

        ctx.EjecutarJs(
            "document.body.insertAdjacentHTML('afterbegin'," +
            "'<div style=\"position:fixed;top:0;left:0;right:0;z-index:99999;background:#0d7d74;color:#fff;" +
            "padding:16px;font:600 15px sans-serif;text-align:center\">BUG-001 CORREGIDO · Tras CERRAR SESIÓN, GET /api/me " +
            "devolvió HTTP ' + arguments[0] + ' (401 esperado · sesión invalidada en el servidor).</div>');",
            status);
        ctx.Capturar("BUG-001-logout-invalida-sesion");

        status.Should().Be(401, "tras cerrar sesión el token debe quedar invalidado (denylist de jti + cookie limpiada)");
    }

    // ------------------------------------------------------------------
    // BUG-002 · Media · Funcional — CORREGIDO
    // Al cambiar el DNI tras validarlo, el panel «IDENTIDAD VERIFICADA» se resetea
    // (obliga a revalidar) y ya no muestra los datos del DNI anterior.
    // ------------------------------------------------------------------
    [Test]
    [Description("BUG-002 (Media, Funcional) CORREGIDO: cambiar el DNI tras validar oculta la identidad anterior (hay que revalidar).")]
    public void BUG002_CambiarDniReseteaLaIdentidadVerificada()
    {
        using var ctx = new UiTestContext(Settings);

        var registro = new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds)
            .IrARegistro()
            .ValidarDni("08456712");         // RENIEC → Pedro Antonio Huamán Soto
        registro.IdentidadVerificada().Should().BeTrue();
        registro.ObtenerNombres().Should().Contain("Pedro");

        // Cambiar el DNI a otro válido y distinto, SIN volver a validar.
        registro.EscribirDni("70112233");    // RENIEC → Lucía Fernanda Rojas Medina

        var sigueVerificada = registro.IdentidadVerificada();
        ctx.Capturar("BUG-002-identidad-reseteada");

        sigueVerificada.Should().BeFalse(
            "al cambiar el DNI, el panel «IDENTIDAD VERIFICADA» debe ocultarse hasta revalidar (ya no muestra los datos del DNI anterior)");
    }

    // ------------------------------------------------------------------
    // BUG-003 · Media · Seguridad — CORREGIDO
    // La verificación en dos pasos (MFA/TOTP) es real: al activarla, el siguiente
    // inicio de sesión exige el código de 6 dígitos antes de entrar al panel.
    // Se usa una cuenta dedicada (Rosa, 72645108) para no afectar a otras pruebas.
    // ------------------------------------------------------------------
    [Test]
    [Description("BUG-003 (Media, Seguridad) CORREGIDO: con MFA activo, el login exige el segundo factor (no entra directo al panel).")]
    public void BUG003_MfaExigeSegundoFactor()
    {
        using var ctx = new UiTestContext(Settings);
        string secret = "";

        var perfil = new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds)
            .IrAIniciarSesion()
            .IniciarSesion("72645108", "rosa12345")
            .IrAPerfil();
        perfil.EstaCargado().Should().BeTrue();

        try
        {
            // Enrolar MFA: abrir modal, leer el secreto TOTP y confirmar con un código válido.
            perfil.AbrirModalMfa();
            secret = perfil.ObtenerSecretoMfa();
            perfil.ConfirmarCodigoMfa(Totp(secret));
            perfil.EsperarCierreModalMfa();

            // Cerrar sesión y volver a iniciar: ahora debe pedir el segundo factor.
            var login = perfil.CerrarSesion()
                .IrAIniciarSesion()
                .IntentarIniciarSesion("72645108", "rosa12345");

            var pideSegundoFactor = login.RetoMfaVisible();
            ctx.Capturar("BUG-003-mfa-exige-segundo-factor");

            pideSegundoFactor.Should().BeTrue(
                "con MFA activo, el login debe exigir el código de 6 dígitos antes del panel");
        }
        finally
        {
            // Limpieza: dejar la cuenta sin MFA para no arrastrar estado a otras ejecuciones.
            try
            {
                if (secret.Length > 0)
                {
                    var login = new LoginPage(ctx.Driver, Settings.WaitTimeoutSeconds);
                    if (login.RetoMfaVisible())
                    {
                        var perfil2 = login.CompletarRetoMfa(Totp(secret)).IrAPerfil();
                        perfil2.EstaCargado();
                        perfil2.AbrirModalMfa();
                        perfil2.ConfirmarCodigoMfa(Totp(secret));
                    }
                }
            }
            catch { /* limpieza best-effort */ }
        }
    }

    // ------------------------------------------------------------------
    // BUG-004 · Media · Funcional / UI — CORREGIDO
    // El botón «Cambiar contraseña» de «Mi perfil» ahora abre un modal funcional
    // (antes no hacía nada): el DOM cambia al pulsarlo.
    // ------------------------------------------------------------------
    [Test]
    [Description("BUG-004 (Media, Funcional/UI) CORREGIDO: «Cambiar contraseña» abre un modal (el DOM cambia al pulsarlo).")]
    public void BUG004_BotonCambiarContrasenaAbreModal()
    {
        using var ctx = new UiTestContext(Settings);

        var perfil = new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds)
            .IrAIniciarSesion()
            .IniciarSesion("45872136", "hampiq123")
            .IrAPerfil();
        perfil.EstaCargado().Should().BeTrue();

        var htmlAntes = ctx.EjecutarJs("return document.body.innerHTML;") as string;
        perfil.PulsarCambiarContrasena();
        Thread.Sleep(600);
        var htmlDespues = ctx.EjecutarJs("return document.body.innerHTML;") as string;
        ctx.Capturar("BUG-004-boton-abre-modal");

        htmlDespues.Should().NotBe(htmlAntes,
            "pulsar «Cambiar contraseña» debe abrir el modal de cambio de contraseña (la página cambia)");
    }
}
