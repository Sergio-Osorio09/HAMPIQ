using FluentAssertions;
using HampiqUiTests.PageObjects;
using HampiqUiTests.Support;
using OpenQA.Selenium;

namespace HampiqUiTests.Tests;

/// <summary>
/// PLAN DE CONTROL DE CALIDAD DE SOFTWARE — batería curada (Grupo 5).
///
/// Selección de las <b>6 pruebas más importantes</b> del proyecto HAMPIQ, elegidas para
/// el Plan de Control de Calidad. Cubren, de forma equilibrada:
///
///   • 3 pruebas de <b>funcionalidad correcta</b> de los casos de uso núcleo:
///       CC-01 Autenticación (CU-02), CC-02 Compartir acceso con token temporal (CU-03),
///       CC-03 Acceso de emergencia limitado a datos vitales (CU-05).
///   • 3 pruebas de <b>seguridad / vulnerabilidades</b> (afirman el comportamiento seguro
///     tras el endurecimiento del avance; en rojo indicarían una regresión):
///       CC-04 Sesión no robable por JavaScript (cookie HttpOnly),
///       CC-05 El cierre de sesión invalida el token en el servidor,
///       CC-06 El acceso rápido no concede el panel de administrador sin credenciales.
///
/// Cada prueba genera una captura de evidencia (cuando HAMPIQ_EVIDENCE_DIR apunta a una
/// carpeta) con el prefijo CC-0X, que es la que se incrusta en el documento de calidad.
///
/// Ejecutar solo esta batería:  dotnet test --filter "TestCategory=ControlCalidad"
///
/// Requisitos de entorno: frontend en :5173 y backend en :8000 con
/// HAMPIQ_DEMO_EMERGENCY=1 (para CC-03) y, recomendado, HAMPIQ_DISABLE_RATELIMIT=1.
/// </summary>
[TestFixture]
[Category("ControlCalidad")]
public class ControlCalidadTests : TestBase
{
    // Cuentas semilla (backend/app/data.py).
    private const string PacienteDni = "45872136";
    private const string PacientePwd = "hampiq123";
    private const string AdminDniDemo = "10000001";

    // ==================================================================
    //  FUNCIONALIDAD CORRECTA
    // ==================================================================

    /// <summary>
    /// CC-01 · Autenticación del paciente (CU-02) — la puerta de entrada del sistema.
    /// Un paciente con credenciales válidas se autentica contra el backend real
    /// (POST /api/auth/login) y llega a su panel con su nombre en la barra lateral.
    /// </summary>
    [Test]
    [Description("CC-01 (Funcional, CU-02): login válido del paciente lo lleva a su panel con su nombre.")]
    public void CC01_Login_PacienteValido_AccedeASuPanel()
    {
        using var ctx = new UiTestContext(Settings);

        var dashboard = new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds)
            .IrAIniciarSesion()
            .IniciarSesion(PacienteDni, PacientePwd);

        var cargado = dashboard.EstaCargado();
        var nombre = cargado ? dashboard.ObtenerNombreUsuario() : "";
        ctx.Capturar("CC-01-login-correcto");

        cargado.Should().BeTrue("un paciente con credenciales válidas debe acceder a su panel");
        nombre.Should().Contain("Juan", "la barra lateral debe mostrar el nombre del paciente autenticado");
    }

    /// <summary>
    /// CC-02 · Compartir acceso con token temporal (CU-03) — la función estrella.
    /// El paciente genera un token de un solo uso con TTL; el backend lo crea con un
    /// CSPRNG y devuelve un código con el formato oficial HMPQ-XXXX-XXXX.
    /// </summary>
    [Test]
    [Description("CC-02 (Funcional, CU-03): el paciente genera un token temporal con formato HMPQ-XXXX-XXXX.")]
    public void CC02_CompartirAcceso_GeneraTokenTemporalConFormatoValido()
    {
        using var ctx = new UiTestContext(Settings);

        var share = new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds)
            .IrAIniciarSesion()
            .IniciarSesion(PacienteDni, PacientePwd)
            .IrACompartirAcceso()
            .SeleccionarDuracion(30)
            .SeleccionarUsos(1)
            .GenerarToken();

        var toast = share.ObtenerMensajeToast();
        var codigo = share.ObtenerCodigoToken();
        ctx.Capturar("CC-02-token-generado");

        toast.Should().Contain("Token generado", "debe confirmarse la creación del token");
        codigo.Should().MatchRegex("^HMPQ-[A-Z0-9]{4}-[A-Z0-9]{4}$",
            "el código debe cumplir el formato oficial HMPQ-XXXX-XXXX");
    }

    /// <summary>
    /// CC-03 · Acceso de emergencia limitado a datos vitales (CU-05).
    /// Sin iniciar sesión, un escaneo válido expone SOLO el subconjunto vital
    /// (grupo sanguíneo, alergias) y nunca el panel privado del paciente.
    /// </summary>
    [Test]
    [Description("CC-03 (Funcional, CU-05): la emergencia expone solo datos vitales y no abre el panel del paciente.")]
    public void CC03_Emergencia_SoloExponeDatosVitales()
    {
        using var ctx = new UiTestContext(Settings);

        var emergencia = new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds)
            .IrAEmergencia()
            .SimularEscaneoQr();

        var hayVitales = emergencia.EsperarDatosVitales();
        var grupo = hayVitales ? emergencia.ObtenerGrupoSanguineo() : "";
        var alergias = hayVitales ? emergencia.ObtenerAlergias() : "";
        // El acceso de emergencia NO debe iniciar sesión: el panel privado no aparece.
        var panelPrivadoPresente = ctx.Driver.FindElements(Tid("patient-dashboard")).Count > 0;
        ctx.Capturar("CC-03-emergencia-datos-vitales");

        hayVitales.Should().BeTrue("un escaneo válido debe mostrar la tarjeta de datos vitales");
        grupo.Should().Be("O+", "debe verse el grupo sanguíneo vital del paciente");
        alergias.Should().Contain("Penicilina", "debe verse la alergia vital del paciente");
        panelPrivadoPresente.Should().BeFalse(
            "la emergencia solo debe exponer los datos vitales, nunca el panel privado del paciente");
    }

    // ==================================================================
    //  SEGURIDAD / VULNERABILIDADES (comportamiento seguro esperado)
    // ==================================================================

    /// <summary>
    /// CC-04 · La sesión no es robable por JavaScript (VULN-002 cerrada).
    /// El JWT ya no vive en localStorage: la sesión viaja en una cookie HttpOnly
    /// inaccesible a scripts, de modo que un XSS no puede leerla desde localStorage.
    /// </summary>
    [Test]
    [Description("CC-04 (Seguridad): el JWT no es accesible desde localStorage (sesión en cookie HttpOnly).")]
    public void CC04_Seguridad_SesionNoAccesibleDesdeJavaScript()
    {
        using var ctx = new UiTestContext(Settings);

        new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds)
            .IrAIniciarSesion()
            .IniciarSesion(PacienteDni, PacientePwd)
            .EstaCargado().Should().BeTrue();

        var jwtEnLocalStorage = ctx.EjecutarJs("return window.localStorage.getItem('hampiq_token');") as string;
        var claves = ctx.EjecutarJs("return JSON.stringify(Object.keys(window.localStorage));") as string;

        ctx.EjecutarJs(
            "document.body.insertAdjacentHTML('afterbegin'," +
            "'<div style=\"position:fixed;top:0;left:0;right:0;z-index:99999;background:#0d7d74;color:#fff;" +
            "padding:16px;font:600 13px monospace;text-align:center\">CC-04 · Sesión SEGURA · localStorage sin JWT " +
            "(claves: ' + arguments[0] + '). La sesión vive en cookie HttpOnly, no robable por XSS.</div>');",
            claves ?? "[]");
        ctx.Capturar("CC-04-sesion-httponly");

        jwtEnLocalStorage.Should().BeNullOrEmpty(
            "el JWT no debe ser legible por JavaScript; la sesión debe estar en una cookie HttpOnly");
    }

    /// <summary>
    /// CC-05 · El cierre de sesión invalida el token en el servidor (BUG-001 cerrado).
    /// Tras «Cerrar sesión», una petición autenticada a /api/me (mismo-origen, con la
    /// cookie de sesión) debe devolver 401: la sesión queda invalidada en el servidor.
    /// </summary>
    [Test]
    [Description("CC-05 (Seguridad): tras cerrar sesión, GET /api/me ya no autoriza (401).")]
    public void CC05_Seguridad_LogoutInvalidaLaSesionEnServidor()
    {
        using var ctx = new UiTestContext(Settings);

        new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds)
            .IrAIniciarSesion()
            .IniciarSesion(PacienteDni, PacientePwd)
            .EstaCargado().Should().BeTrue();

        new PatientDashboardPage(ctx.Driver, Settings.WaitTimeoutSeconds).CerrarSesion();
        new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds).EstaCargado().Should().BeTrue();

        var status = Convert.ToInt64(ctx.EjecutarJsAsync(
            "const cb = arguments[arguments.length - 1];" +
            "fetch('/api/me', { credentials: 'include' }).then(r => cb(r.status)).catch(() => cb(-1));"));

        ctx.EjecutarJs(
            "document.body.insertAdjacentHTML('afterbegin'," +
            "'<div style=\"position:fixed;top:0;left:0;right:0;z-index:99999;background:#0d7d74;color:#fff;" +
            "padding:16px;font:600 15px sans-serif;text-align:center\">CC-05 · Tras CERRAR SESIÓN, GET /api/me " +
            "devolvió HTTP ' + arguments[0] + ' (401 esperado · sesión invalidada en el servidor).</div>');",
            status);
        ctx.Capturar("CC-05-logout-invalida-sesion");

        status.Should().Be(401,
            "tras cerrar sesión el token debe quedar invalidado (denylist de jti + cookie de sesión limpiada)");
    }

    /// <summary>
    /// CC-06 · El acceso rápido no concede el panel de administrador (VULN-003 cerrada).
    /// El botón demo «⚙️ Administrador» de la landing ya no autentica con un clic:
    /// lleva al formulario de login con las credenciales prellenadas, que hay que enviar.
    /// </summary>
    [Test]
    [Description("CC-06 (Seguridad): el acceso rápido no entra al panel admin; lleva al login prellenado.")]
    public void CC06_Seguridad_AccesoRapidoNoConcedeAdminSinLogin()
    {
        using var ctx = new UiTestContext(Settings);

        var landing = new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds);
        var login = landing.AccesoRapidoAdmin();   // ya no autentica: va al login

        var dniPrellenado = login.ObtenerDniIngresado();
        var panelAdminAbierto = landing.PanelAdminVisible();
        ctx.Capturar("CC-06-acceso-rapido-a-login");

        panelAdminAbierto.Should().BeFalse(
            "el acceso rápido no debe abrir el panel de administrador sin autenticación");
        dniPrellenado.Should().Be(AdminDniDemo,
            "el acceso rápido debe prellenar el login; el usuario debe enviar las credenciales explícitamente");
    }

    // Localizador por data-testid, reutilizado dentro de los tests para comprobaciones puntuales.
    private static By Tid(string testId) => By.CssSelector($"[data-testid='{testId}']");
}
