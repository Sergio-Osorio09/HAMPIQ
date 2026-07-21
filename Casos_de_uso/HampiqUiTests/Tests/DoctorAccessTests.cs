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
    [Description("CP-16 · Multi-paciente: el médico valida el token de OTRA paciente (María del Carmen) y ve SU historial, no el de Juan.")]
    public void MedicoValidaTokenDeOtraPaciente_VeSusDatos()
    {
        using var ctx = new UiTestContext(Settings);

        // 1) Una SEGUNDA paciente (María del Carmen Torres, DNI 53817246) inicia sesión y
        //    genera un token FRESCO. Antes se usaba un token semilla de usos finitos, que se
        //    agotaba entre ejecuciones (uses_left 3→0) y hacía la prueba no repetible; generar
        //    uno nuevo en cada corrida la vuelve determinista, como hace CP-08 con Juan.
        var share = new LandingPage(ctx.Driver, Settings.WaitTimeoutSeconds)
            .IrAIniciarSesion()
            .IniciarSesion("53817246", "maria12345")
            .IrACompartirAcceso();
        share.SeleccionarDuracion(30).SeleccionarUsos(1).GenerarToken();
        var codigo = share.ObtenerCodigoToken();

        // 2) El médico cierra la sesión de la paciente, inicia sesión y valida ese token.
        var acceso = share.CerrarSesion()
            .IrAIniciarSesion()
            .IniciarSesionComoMedico("40221785", "medico123")
            .IrAccesoPorToken()
            .IngresarToken(codigo);

        var concedido = acceso.AccesoConcedido();
        var banner = concedido ? acceso.ObtenerBannerAcceso() : "";
        ctx.Capturar("CP-16-multipaciente-maria");

        concedido.Should().BeTrue("con un token válido de otra paciente, el médico debe acceder a SU historial");
        banner.Should().Contain("María del Carmen",
            "el historial mostrado debe ser el de la paciente del token (María del Carmen), no el de Juan");
        banner.Should().NotContain("Juan",
            "el aislamiento entre pacientes debe impedir que aparezca el historial de otro paciente");
    }
}
