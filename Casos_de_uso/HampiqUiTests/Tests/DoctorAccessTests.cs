using FluentAssertions;
using HampiqUiTests.PageObjects;
using HampiqUiTests.Support;

namespace HampiqUiTests.Tests;

/// <summary>
/// CP-08 · Acceso del médico mediante token (CU-04). Prueba end-to-end entre roles:
/// el paciente genera un token y el médico, en otra sesión, lo valida y accede al
/// historial autorizado.
/// </summary>
[TestFixture]
public class DoctorAccessTests : TestBase
{
    [Test]
    [Description("CP-08 · El médico valida el token del paciente y accede a su historial.")]
    public void MedicoValidaTokenDelPaciente_AccedeAlHistorial()
    {
        using var ctx = new UiTestContext(Settings);

        // 1) El paciente inicia sesión y genera un token de acceso.
        var share = new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds)
            .IrAIniciarSesion()
            .IniciarSesion("45872136", "hampiq123")
            .IrACompartirAcceso();
        share.SeleccionarDuracion(30).SeleccionarUsos(1).GenerarToken();
        var codigo = share.ObtenerCodigoToken();

        // 2) Cierra sesión e inicia como médico; va a «Acceso por token».
        var acceso = share.CerrarSesion()
            .IrAIniciarSesion()
            .IniciarSesionComoMedico("40221785", "medico123")
            .IrAccesoPorToken();

        // 3) Valida el token del paciente y accede al historial.
        acceso.IngresarToken(codigo);
        var concedido = acceso.AccesoConcedido();
        ctx.Capturar("CP-08-medico-accede-historial");

        concedido.Should().BeTrue("con un token válido el médico debe acceder al historial");
        acceso.ObtenerBannerAcceso().Should().Contain("Juan Carlos Pérez");
    }

    [Test]
    [Description("CP-16 · Multi-paciente: el médico valida el token de OTRA paciente (Rosa) y ve SU historial, no el de Juan.")]
    public void MedicoValidaTokenDeOtraPaciente_VeSusDatos()
    {
        using var ctx = new UiTestContext(Settings);

        // El médico valida el token sembrado de la paciente Rosa Elena (DNI 72645108).
        var acceso = new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds)
            .IrAIniciarSesion()
            .IniciarSesionComoMedico("40221785", "medico123")
            .IrAccesoPorToken()
            .IngresarToken("HMPQ-4T7N-1B9C");

        var concedido = acceso.AccesoConcedido();
        ctx.Capturar("CP-16-multipaciente-rosa");

        concedido.Should().BeTrue("con un token válido de Rosa, el médico debe acceder a SU historial");
        acceso.ObtenerBannerAcceso().Should().Contain("Rosa Elena",
            "el historial mostrado debe ser el de la paciente del token (Rosa), no el de Juan");
    }
}
