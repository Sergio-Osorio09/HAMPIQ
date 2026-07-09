using OpenQA.Selenium;

namespace HampiqUiTests.PageObjects;

/// <summary>
/// Página de inicio (landing) de HAMPIQ. Es el punto de entrada de los tres casos
/// de prueba: desde aquí se navega al inicio de sesión o al modo emergencia.
/// </summary>
public class LandingPage : BasePage
{
    public LandingPage(IWebDriver driver, int waitSeconds) : base(driver, waitSeconds) { }

    /// <summary>¿Se muestra la landing? (botón «Iniciar sesión» visible).</summary>
    public bool EstaCargado()
    {
        try { return WaitVisible(Tid("landing-login")).Displayed; }
        catch (WebDriverTimeoutException) { return false; }
    }

    public LoginPage IrAIniciarSesion()
    {
        Click(Tid("landing-login"));
        return new LoginPage(Driver, WaitSeconds);
    }

    public EmergencyPage IrAEmergencia()
    {
        Click(Tid("landing-emergency"));
        return new EmergencyPage(Driver, WaitSeconds);
    }

    public RegisterPage IrARegistro()
    {
        Click(Tid("landing-register"));
        return new RegisterPage(Driver, WaitSeconds);
    }

    /// <summary>
    /// Pulsa el botón de acceso rápido «⚙️ Administrador». Tras el hardening (VULN-003),
    /// este botón YA NO inicia sesión: solo prellena las credenciales demo en el
    /// formulario de login, que hay que enviar explícitamente. Devuelve la pantalla de login.
    /// </summary>
    public LoginPage AccesoRapidoAdmin()
    {
        Click(Tid("landing-quick-admin"));
        return new LoginPage(Driver, WaitSeconds);
    }

    /// <summary>¿Se muestra el panel de administrador? (para comprobar que el acceso rápido NO entra).</summary>
    public bool PanelAdminVisible()
    {
        try { return WaitVisible(Tid("admin-panel")).Displayed; }
        catch (WebDriverTimeoutException) { return false; }
    }
}
