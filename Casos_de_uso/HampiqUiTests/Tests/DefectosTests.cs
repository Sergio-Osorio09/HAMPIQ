using FluentAssertions;
using HampiqUiTests.PageObjects;
using HampiqUiTests.Support;

namespace HampiqUiTests.Tests;

/// <summary>
/// REPORTE QA — Defectos encontrados en HAMPIQ.
///
/// Estas pruebas afirman el comportamiento CORRECTO esperado, de modo que
/// FALLAN mientras el defecto exista: una prueba en rojo aquí = un bug reproducido.
/// Se marcan con [Category("Defectos")] para poder ejecutarlas por separado y
/// cada una captura una evidencia del estado defectuoso antes de la aserción.
/// </summary>
[TestFixture]
[Category("Defectos")]
public class DefectosTests : TestBase
{
    // ------------------------------------------------------------------
    // BUG-001 · Alta · Seguridad
    // El cierre de sesión no invalida el token en el servidor: no existe un
    // endpoint de logout y el JWT sigue siendo válido (exp = 8 h). Un token
    // capturado antes de cerrar sesión sigue autorizando /api/me.
    // ------------------------------------------------------------------
    [Test]
    [Description("BUG-001 (Alta, Seguridad): tras cerrar sesión, el token JWT anterior sigue autorizando /api/me (se espera 401).")]
    public void BUG001_LogoutNoInvalidaElTokenEnElServidor()
    {
        using var ctx = new UiTestContext(Settings);

        // 1) Iniciar sesión y capturar el token guardado por el frontend.
        new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds)
            .IrAIniciarSesion()
            .IniciarSesion("45872136", "hampiq123")
            .EstaCargado();
        var token = ctx.EjecutarJs("return window.localStorage.getItem('hampiq_token');") as string;
        token.Should().NotBeNullOrEmpty("el inicio de sesión debe guardar un token");

        // 2) Cerrar sesión desde la interfaz.
        new PatientDashboardPage(ctx.Driver, Settings.WaitTimeoutSeconds).CerrarSesion();

        // 3) Reutilizar el token anterior contra un endpoint protegido.
        var status = Convert.ToInt64(ctx.EjecutarJsAsync(
            "const cb = arguments[arguments.length - 1];" +
            "fetch('http://127.0.0.1:8000/api/me', { headers: { Authorization: 'Bearer ' + arguments[0] } })" +
            "  .then(r => cb(r.status)).catch(() => cb(-1));",
            token!));

        // Evidencia visual: mostrar el resultado en la propia página.
        ctx.EjecutarJs(
            "document.body.insertAdjacentHTML('afterbegin'," +
            "'<div style=\"position:fixed;top:0;left:0;right:0;z-index:99999;background:#c0202f;color:#fff;" +
            "padding:16px;font:600 15px sans-serif;text-align:center\">BUG-001 · Tras CERRAR SESIÓN, GET /api/me " +
            "con el token anterior devolvió HTTP ' + arguments[0] + ' (se esperaba 401 · sesión no invalidada).</div>');",
            status);
        ctx.Capturar("BUG-001-logout-token-valido");

        status.Should().Be(401,
            "tras cerrar sesión el token debería quedar invalidado (401); si responde 200, la sesión sigue viva en el servidor");
    }

    // ------------------------------------------------------------------
    // BUG-002 · Media · Funcional
    // El formulario de registro conserva la identidad verificada de un DNI
    // anterior cuando el usuario cambia el DNI sin volver a validar.
    // ------------------------------------------------------------------
    [Test]
    [Description("BUG-002 (Media, Funcional): al cambiar el DNI tras validarlo, el panel sigue mostrando la identidad del DNI anterior.")]
    public void BUG002_RegistroConservaIdentidadAlCambiarDni()
    {
        using var ctx = new UiTestContext(Settings);

        var registro = new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds)
            .IrARegistro()
            .ValidarDni("08456712");         // RENIEC → Pedro Antonio Huamán Soto
        registro.IdentidadVerificada().Should().BeTrue();
        registro.ObtenerNombres().Should().Contain("Pedro");

        // Cambiar el DNI a otro válido y distinto, SIN volver a validar.
        registro.EscribirDni("70112233");    // RENIEC → Lucía Fernanda Rojas Medina

        var nombresTrasCambio = registro.ObtenerNombres();
        ctx.Capturar("BUG-002-identidad-stale");

        nombresTrasCambio.Should().NotContain("Pedro",
            "al cambiar el DNI, el panel «IDENTIDAD VERIFICADA» debería resetearse; sigue mostrando los datos del DNI anterior");
    }

    // ------------------------------------------------------------------
    // BUG-003 · Media · Seguridad
    // La verificación en dos pasos (MFA) es cosmética: activarla no exige un
    // segundo factor en el siguiente inicio de sesión (ni persiste).
    // ------------------------------------------------------------------
    [Test]
    [Description("BUG-003 (Media, Seguridad): activar MFA no exige un segundo factor en el siguiente login (entra directo al panel).")]
    public void BUG003_MfaEsCosmetico()
    {
        using var ctx = new UiTestContext(Settings);

        var perfil = new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds)
            .IrAIniciarSesion()
            .IniciarSesion("45872136", "hampiq123")
            .IrAPerfil();
        perfil.EstaCargado().Should().BeTrue();
        perfil.ActivarMfa();

        // Cerrar sesión y volver a iniciar sesión con el mismo usuario.
        var dashboard = perfil.CerrarSesion()
            .IrAIniciarSesion()
            .IniciarSesion("45872136", "hampiq123");

        var entroDirectoAlPanel = dashboard.EstaCargado();
        ctx.Capturar("BUG-003-mfa-sin-segundo-factor");

        entroDirectoAlPanel.Should().BeFalse(
            "con MFA activo, el login debería exigir un segundo factor antes del panel; entra directo, así que MFA no tiene efecto");
    }

    // ------------------------------------------------------------------
    // BUG-004 · Media · Funcional / UI
    // Botones sin funcionalidad en «Mi perfil»: «Cambiar contraseña» (y otros)
    // no tienen manejador y no producen ningún efecto al pulsarlos.
    // ------------------------------------------------------------------
    [Test]
    [Description("BUG-004 (Media, Funcional/UI): el botón «Cambiar contraseña» de Mi perfil no hace nada (no navega, no abre modal, no da feedback).")]
    public void BUG004_BotonCambiarContrasenaSinFuncionalidad()
    {
        using var ctx = new UiTestContext(Settings);

        var perfil = new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds)
            .IrAIniciarSesion()
            .IniciarSesion("45872136", "hampiq123")
            .IrAPerfil();
        perfil.EstaCargado().Should().BeTrue();

        var htmlAntes = ctx.EjecutarJs("return document.body.innerHTML;") as string;
        perfil.PulsarCambiarContrasena();
        Thread.Sleep(1000);
        var htmlDespues = ctx.EjecutarJs("return document.body.innerHTML;") as string;
        ctx.Capturar("BUG-004-boton-muerto");

        htmlDespues.Should().NotBe(htmlAntes,
            "pulsar «Cambiar contraseña» debería abrir un formulario/modal o navegar; la página no cambia en absoluto (botón sin funcionalidad)");
    }
}
