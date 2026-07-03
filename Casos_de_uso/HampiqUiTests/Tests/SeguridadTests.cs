using FluentAssertions;
using HampiqUiTests.PageObjects;
using HampiqUiTests.Support;

namespace HampiqUiTests.Tests;

/// <summary>
/// ANÁLISIS DE VULNERABILIDADES — intento de romper HAMPIQ.
///
/// Como en el reporte de defectos, cada prueba afirma el comportamiento SEGURO
/// esperado, de modo que FALLA mientras la vulnerabilidad exista (una prueba en
/// rojo = una vulnerabilidad reproducida). Categoría [Category("Seguridad")].
/// </summary>
[TestFixture]
[Category("Seguridad")]
public class SeguridadTests : TestBase
{
    // ------------------------------------------------------------------
    // VULN-001 · Media · Enumeración de cuentas
    // El registro devuelve un mensaje distinto ("Ya existe una cuenta") cuando el
    // DNI ya tiene cuenta, permitiendo enumerar qué usuarios están registrados.
    // (El login sí está protegido contra enumeración, pero el registro no.)
    // ------------------------------------------------------------------
    [Test]
    [Description("VULN-001 (Media, Enumeración): registrar un DNI existente revela que la cuenta ya existe.")]
    public void VULN001_EnumeracionDeCuentasEnRegistro()
    {
        using var ctx = new UiTestContext(Settings);

        var registro = new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds)
            .IrARegistro()
            .ValidarDni("45872136");   // DNI del paciente semilla (la cuenta ya existe)
        registro.IdentidadVerificada().Should().BeTrue();

        registro.CompletarYCrearCuenta("atacante@correo.com", "999888777", "Password123");

        var error = registro.ObtenerError();
        ctx.Capturar("VULN-001-enumeracion-registro");

        error.Should().NotContain("Ya existe",
            "el registro no debería revelar si un DNI ya tiene cuenta (permite enumerar usuarios registrados)");
    }

    // ------------------------------------------------------------------
    // VULN-002 · Media · Almacenamiento inseguro de sesión
    // El JWT se guarda en localStorage, accesible a cualquier script de la página;
    // un XSS podría robarlo. Lo seguro sería una cookie HttpOnly.
    // ------------------------------------------------------------------
    [Test]
    [Description("VULN-002 (Media, Sesión): el JWT se guarda en localStorage y es legible por JavaScript (no HttpOnly).")]
    public void VULN002_TokenDeSesionAccesiblePorJavaScript()
    {
        using var ctx = new UiTestContext(Settings);

        new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds)
            .IrAIniciarSesion()
            .IniciarSesion("45872136", "hampiq123")
            .EstaCargado();

        var token = ctx.EjecutarJs("return window.localStorage.getItem('hampiq_token');") as string;

        // Evidencia: demostrar en la página que el token es legible desde JS.
        ctx.EjecutarJs(
            "document.body.insertAdjacentHTML('afterbegin'," +
            "'<div style=\"position:fixed;top:0;left:0;right:0;z-index:99999;background:#c0202f;color:#fff;" +
            "padding:16px;font:600 13px monospace;text-align:center;word-break:break-all\">VULN-002 · JWT legible por " +
            "JavaScript desde localStorage (robable por XSS): ' + (arguments[0] || '').slice(0, 64) + '…</div>');",
            token ?? "");
        ctx.Capturar("VULN-002-token-en-localstorage");

        token.Should().BeNullOrEmpty(
            "el token debería estar en una cookie HttpOnly inaccesible a JavaScript; está en localStorage y es legible, por lo que un XSS podría robar la sesión");
    }

    // ------------------------------------------------------------------
    // VULN-003 · Alta (en producción) · Control de acceso
    // La landing ofrece botones de «acceso rápido» que inician sesión como
    // Administrador / Médico / Paciente SIN pedir credenciales (las credenciales
    // demo están embebidas en el cliente). En producción, cualquier visitante
    // obtendría acceso de administrador con un solo clic.
    // ------------------------------------------------------------------
    [Test]
    [Description("VULN-003 (Alta en producción, Acceso): se accede al panel de administrador con un clic, sin credenciales.")]
    public void VULN003_AccesoAdminSinCredenciales()
    {
        using var ctx = new UiTestContext(Settings);

        var panel = new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds)
            .AccesoRapidoAdmin();   // no se ingresa ninguna credencial

        var entroComoAdmin = panel.EstaCargado();
        ctx.Capturar("VULN-003-admin-sin-credenciales");

        entroComoAdmin.Should().BeFalse(
            "no debería accederse al panel de administrador sin credenciales; los botones de acceso rápido conceden acceso privilegiado a cualquier visitante");
    }
}
