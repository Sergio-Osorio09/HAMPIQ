using OpenQA.Selenium;

namespace HampiqUiTests.PageObjects;

/// <summary>
/// Formulario de inicio de sesión (CU-02). Permite autenticarse con DNI + contraseña
/// y leer el mensaje de error cuando las credenciales son incorrectas.
/// </summary>
public class LoginPage : BasePage
{
    public LoginPage(IWebDriver driver, int waitSeconds) : base(driver, waitSeconds) { }

    /// <summary>Inicia sesión y devuelve el panel del paciente (flujo principal).</summary>
    public PatientDashboardPage IniciarSesion(string dni, string password)
    {
        CompletarCredenciales(dni, password);
        return new PatientDashboardPage(Driver, WaitSeconds);
    }

    /// <summary>Inicia sesión como médico y devuelve su pantalla de inicio.</summary>
    public DoctorHomePage IniciarSesionComoMedico(string dni, string password)
    {
        CompletarCredenciales(dni, password);
        return new DoctorHomePage(Driver, WaitSeconds);
    }

    /// <summary>Inicia sesión como administrador y devuelve el panel general.</summary>
    public AdminPanelPage IniciarSesionComoAdmin(string dni, string password)
    {
        CompletarCredenciales(dni, password);
        return new AdminPanelPage(Driver, WaitSeconds);
    }

    /// <summary>Envía el formulario sin asumir éxito (para el flujo alterno de error).</summary>
    public LoginPage IntentarIniciarSesion(string dni, string password)
    {
        CompletarCredenciales(dni, password);
        return this;
    }

    public string ObtenerMensajeError() => WaitVisible(Tid("login-error")).Text.Trim();

    /// <summary>Valor prellenado del campo DNI (para verificar el «acceso rápido» de demo).</summary>
    public string ObtenerDniIngresado() => WaitVisible(Tid("login-dni")).GetAttribute("value") ?? "";

    /// <summary>¿Se está pidiendo el segundo factor (pantalla de reto MFA)?</summary>
    public bool RetoMfaVisible()
    {
        try { return WaitVisible(Tid("mfa-challenge")).Displayed; }
        catch (WebDriverTimeoutException) { return false; }
    }

    /// <summary>Completa el reto MFA con el código de 6 dígitos y devuelve el panel del paciente.</summary>
    public PatientDashboardPage CompletarRetoMfa(string code)
    {
        Type(Tid("mfa-code"), code);
        Click(Tid("mfa-submit"));
        return new PatientDashboardPage(Driver, WaitSeconds);
    }

    private void CompletarCredenciales(string dni, string password)
    {
        Type(Tid("login-dni"), dni);
        Type(Tid("login-password"), password);
        Click(Tid("login-submit"));
    }
}
