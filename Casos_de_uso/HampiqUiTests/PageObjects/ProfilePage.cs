using OpenQA.Selenium;
using OpenQA.Selenium.Support.UI;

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

    /// <summary>Abre el modal de verificación en dos pasos (enrolar o desactivar).</summary>
    public ProfilePage AbrirModalMfa()
    {
        Click(Tid("profile-mfa-toggle"));
        WaitVisible(Tid("mfa-modal"));
        return this;
    }

    /// <summary>
    /// Devuelve el secreto TOTP del modal de enrolamiento. Lee el texto por JavaScript
    /// (no depende de <c>Displayed</c>) y espera hasta 30 s, porque el secreto solo
    /// aparece tras la respuesta de <c>/api/mfa/enroll</c> (round-trip de red + render).
    /// </summary>
    public string ObtenerSecretoMfa()
    {
        var wait = new WebDriverWait(Driver, TimeSpan.FromSeconds(Math.Max(WaitSeconds, 30)));
        wait.IgnoreExceptionTypes(typeof(StaleElementReferenceException));
        return wait.Until(d =>
        {
            var txt = (string?)((IJavaScriptExecutor)d).ExecuteScript(
                "var e=document.querySelector('[data-testid=\"mfa-secret\"]');return e?e.textContent.trim():null;");
            return string.IsNullOrEmpty(txt) ? null : txt;
        })!;
    }

    /// <summary>
    /// Escribe el código de 6 dígitos en el modal de MFA y confirma. Se hace por
    /// JavaScript (setter nativo + evento input para el input controlado de React, y
    /// click directo) porque el modal usa una animación de escala que hace que Selenium
    /// considere sus hijos «no visibles» en headless, aunque estén en el DOM.
    /// </summary>
    public ProfilePage ConfirmarCodigoMfa(string code)
    {
        var wait = new WebDriverWait(Driver, TimeSpan.FromSeconds(Math.Max(WaitSeconds, 30)));
        wait.Until(d => (bool)((IJavaScriptExecutor)d).ExecuteScript(
            "return !!document.querySelector('[data-testid=\"mfa-modal-code\"]');"));
        var js = (IJavaScriptExecutor)Driver;
        js.ExecuteScript(
            "var el=document.querySelector('[data-testid=\"mfa-modal-code\"]');" +
            "var set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;" +
            "set.call(el, arguments[0]); el.dispatchEvent(new Event('input',{bubbles:true}));", code);
        js.ExecuteScript("document.querySelector('[data-testid=\"mfa-modal-submit\"]').click();");
        return this;
    }

    /// <summary>Espera a que el modal de MFA se cierre (operación completada con éxito).</summary>
    public void EsperarCierreModalMfa() =>
        Wait.Until(d => d.FindElements(Tid("mfa-modal")).Count == 0);

    /// <summary>Pulsa el botón «Cambiar contraseña» (abre el modal).</summary>
    public void PulsarCambiarContrasena() => Click(Tid("profile-change-password"));

    /// <summary>Cierra la sesión del paciente y vuelve a la landing.</summary>
    public LandingPage CerrarSesion()
    {
        Click(Tid("logout"));
        return new LandingPage(Driver, WaitSeconds);
    }
}
