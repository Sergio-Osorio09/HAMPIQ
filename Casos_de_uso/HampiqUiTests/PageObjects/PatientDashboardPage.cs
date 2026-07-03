using OpenQA.Selenium;

namespace HampiqUiTests.PageObjects;

/// <summary>
/// Panel del paciente tras iniciar sesión. Confirma que la autenticación tuvo éxito
/// y permite navegar al módulo "Compartir acceso" (generación de tokens, CU-03).
/// </summary>
public class PatientDashboardPage : BasePage
{
    public PatientDashboardPage(IWebDriver driver, int waitSeconds) : base(driver, waitSeconds) { }

    public bool EstaCargado()
    {
        try { return WaitVisible(Tid("patient-dashboard")).Displayed; }
        catch (WebDriverTimeoutException) { return false; }
    }

    public string ObtenerNombreUsuario() => WaitVisible(Tid("sidebar-username")).Text.Trim();

    public SharePage IrACompartirAcceso()
    {
        Click(Tid("nav-share"));
        return new SharePage(Driver, WaitSeconds);
    }

    public MedicinesPage IrABuscarMedicina()
    {
        Click(Tid("nav-medicines"));
        return new MedicinesPage(Driver, WaitSeconds);
    }

    public AuditPage IrAAuditoria()
    {
        Click(Tid("nav-audit"));
        return new AuditPage(Driver, WaitSeconds);
    }

    public ProfilePage IrAPerfil()
    {
        Click(Tid("nav-profile"));
        return new ProfilePage(Driver, WaitSeconds);
    }

    /// <summary>Cierra la sesión del paciente y vuelve a la landing.</summary>
    public LandingPage CerrarSesion()
    {
        Click(Tid("logout"));
        return new LandingPage(Driver, WaitSeconds);
    }
}
