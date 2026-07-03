using OpenQA.Selenium;

namespace HampiqUiTests.PageObjects;

/// <summary>Pantalla «Mi perfil» del paciente (seguridad, notificaciones, privacidad).</summary>
public class ProfilePage : BasePage
{
    public ProfilePage(IWebDriver driver, int waitSeconds) : base(driver, waitSeconds) { }

    public bool EstaCargado()
    {
        try { return WaitVisible(Tid("patient-profile")).Displayed; }
        catch (WebDriverTimeoutException) { return false; }
    }

    /// <summary>Activa el toggle de verificación en dos pasos (MFA).</summary>
    public ProfilePage ActivarMfa()
    {
        Click(Tid("profile-mfa-toggle"));
        return this;
    }

    /// <summary>Pulsa el botón «Cambiar contraseña».</summary>
    public void PulsarCambiarContrasena() => Click(Tid("profile-change-password"));

    /// <summary>Cierra la sesión del paciente y vuelve a la landing.</summary>
    public LandingPage CerrarSesion()
    {
        Click(Tid("logout"));
        return new LandingPage(Driver, WaitSeconds);
    }
}
