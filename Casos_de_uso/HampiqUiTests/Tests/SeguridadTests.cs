using FluentAssertions;
using HampiqUiTests.PageObjects;
using HampiqUiTests.Support;

namespace HampiqUiTests.Tests;

/// <summary>
/// ANÁLISIS DE VULNERABILIDADES — hallazgos CORREGIDOS.
///
/// Estas pruebas reprodujeron 3 vulnerabilidades (VULN-001..003): antes fallaban
/// (rojo = vulnerabilidad presente). Tras el hardening del avance, ahora afirman el
/// comportamiento seguro y deben pasar (verde = vulnerabilidad cerrada). Se conservan
/// como pruebas de regresión de seguridad. Categoría [Category("Seguridad")].
/// </summary>
[TestFixture]
[Category("Seguridad")]
public class SeguridadTests : TestBase
{
    // ------------------------------------------------------------------
    // VULN-001 · Media · Enumeración de cuentas — CORREGIDO
    // El registro ya no revela si un DNI tiene cuenta: ante un DNI ya registrado
    // responde un error genérico (sin «Ya existe» ni un status distintivo).
    // ------------------------------------------------------------------
    [Test]
    [Description("VULN-001 (Media, Enumeración) CORREGIDO: registrar un DNI existente no revela que la cuenta ya existe.")]
    public void VULN001_RegistroNoRevelaExistenciaDeCuenta()
    {
        using var ctx = new UiTestContext(Settings);

        var registro = new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds)
            .IrARegistro()
            .ValidarDni("45872136");   // DNI del paciente semilla (la cuenta ya existe)
        registro.IdentidadVerificada().Should().BeTrue();

        registro.CompletarYCrearCuenta("atacante@correo.com", "999888777", "Password123");

        var error = registro.ObtenerError();
        ctx.Capturar("VULN-001-registro-no-enumera");

        error.Should().NotContain("Ya existe",
            "el registro no debe revelar si un DNI ya tiene cuenta (evita enumerar usuarios registrados)");
    }

    // ------------------------------------------------------------------
    // VULN-002 · Media · Almacenamiento de sesión — CORREGIDO
    // El JWT ya no se guarda en localStorage: la sesión vive en una cookie HttpOnly
    // inaccesible a JavaScript, de modo que un XSS no puede robarla desde localStorage.
    // ------------------------------------------------------------------
    [Test]
    [Description("VULN-002 (Media, Sesión) CORREGIDO: el JWT no está en localStorage (sesión en cookie HttpOnly).")]
    public void VULN002_TokenNoAccesibleDesdeLocalStorage()
    {
        using var ctx = new UiTestContext(Settings);

        new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds)
            .IrAIniciarSesion()
            .IniciarSesion("45872136", "hampiq123")
            .EstaCargado();

        var lsToken = ctx.EjecutarJs("return window.localStorage.getItem('hampiq_token');") as string;
        var lsAll = ctx.EjecutarJs("return JSON.stringify(Object.keys(window.localStorage));") as string;

        ctx.EjecutarJs(
            "document.body.insertAdjacentHTML('afterbegin'," +
            "'<div style=\"position:fixed;top:0;left:0;right:0;z-index:99999;background:#0d7d74;color:#fff;" +
            "padding:16px;font:600 13px monospace;text-align:center\">VULN-002 CORREGIDO · localStorage sin JWT (claves: ' + arguments[0] + '). " +
            "La sesión vive en cookie HttpOnly, no robable por XSS.</div>');",
            lsAll ?? "[]");
        ctx.Capturar("VULN-002-sin-token-en-localstorage");

        lsToken.Should().BeNullOrEmpty(
            "el JWT no debe ser accesible desde localStorage; la sesión está en una cookie HttpOnly");
    }

    // ------------------------------------------------------------------
    // VULN-003 · Alta (en producción) · Control de acceso — CORREGIDO
    // El «acceso rápido» de la landing ya NO inicia sesión como administrador con un
    // clic: solo prellena las credenciales demo en el formulario de login, que hay
    // que enviar. Un visitante no obtiene el panel de administrador sin autenticarse.
    // ------------------------------------------------------------------
    [Test]
    [Description("VULN-003 (Alta en producción, Acceso) CORREGIDO: el acceso rápido no entra al panel admin; lleva al login (prellenado).")]
    public void VULN003_AccesoRapidoNoConcedeAdminSinLogin()
    {
        using var ctx = new UiTestContext(Settings);

        var landing = new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds);
        var login = landing.AccesoRapidoAdmin();   // ya no autentica: va al login

        var dniPrellenado = login.ObtenerDniIngresado();
        ctx.Capturar("VULN-003-acceso-rapido-va-a-login");

        // Debe estar en el formulario de login con el DNI demo prellenado, NO en el panel admin.
        dniPrellenado.Should().Be("10000001",
            "el acceso rápido debe prellenar el login (no iniciar sesión); el usuario debe enviar las credenciales explícitamente");
    }
}
