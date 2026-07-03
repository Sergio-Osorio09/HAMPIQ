using OpenQA.Selenium;

namespace HampiqUiTests.PageObjects;

/// <summary>
/// Formulario de registro (CU-01). Valida la identidad contra RENIEC a partir del
/// DNI y autocompleta los datos oficiales (no editables).
/// </summary>
public class RegisterPage : BasePage
{
    public RegisterPage(IWebDriver driver, int waitSeconds) : base(driver, waitSeconds) { }

    public RegisterPage ValidarDni(string dni)
    {
        Type(Tid("reg-dni"), dni);
        Click(Tid("reg-validar"));
        return this;
    }

    /// <summary>
    /// Cambia el valor del campo DNI SIN pulsar «Validar» (para probar el reseteo del panel).
    /// Usa el setter nativo + evento «input» para que el input controlado de React registre el
    /// cambio (Clear()/SendKeys no siempre lo propaga en inputs con maxLength ya lleno).
    /// </summary>
    public RegisterPage EscribirDni(string dni)
    {
        var input = WaitVisible(Tid("reg-dni"));
        ((IJavaScriptExecutor)Driver).ExecuteScript(
            "const el = arguments[0], v = arguments[1];" +
            "const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;" +
            "setter.call(el, v);" +
            "el.dispatchEvent(new Event('input', { bubbles: true }));",
            input, dni);
        return this;
    }

    public bool IdentidadVerificada()
    {
        try { return WaitVisible(Tid("reg-verified")).Displayed; }
        catch (WebDriverTimeoutException) { return false; }
    }

    public string ObtenerNombres() => WaitVisible(Tid("reg-nombres")).Text.Trim();

    /// <summary>Completa correo, teléfono y contraseña y pulsa «Crear cuenta».</summary>
    public RegisterPage CompletarYCrearCuenta(string correo, string telefono, string password)
    {
        Type(Tid("reg-correo"), correo);
        Type(Tid("reg-telefono"), telefono);
        Type(Tid("reg-password"), password);
        Click(Tid("reg-crear"));
        return this;
    }

    public string ObtenerError() => WaitVisible(Tid("reg-error")).Text.Trim();
}
