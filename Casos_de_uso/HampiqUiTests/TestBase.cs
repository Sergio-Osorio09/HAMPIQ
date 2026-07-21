using HampiqUiTests.Config;
using Microsoft.Extensions.Configuration;

namespace HampiqUiTests;

/// <summary>
/// Clase base de todas las clases de prueba. Lee <c>appsettings.json</c> una sola
/// vez (con <c>[OneTimeSetUp]</c>) antes de ejecutar los tests del fixture y expone
/// la configuración ya enlazada a un objeto <see cref="TestSettings"/>. Las clases
/// de test heredan de ella para acceder a <see cref="Settings"/>.
/// </summary>
public abstract class TestBase
{
    protected static TestSettings Settings { get; private set; } = new();

    [OneTimeSetUp]
    public void CargarConfiguracion()
    {
        var config = new ConfigurationBuilder()
            .SetBasePath(AppContext.BaseDirectory)
            .AddJsonFile("appsettings.json", optional: false, reloadOnChange: false)
            .Build();

        Settings = config.GetSection("AutomationSettings").Get<TestSettings>() ?? new TestSettings();

        // Permite forzar modo headless desde el entorno (p. ej. integración continua)
        // sin editar appsettings.json: HAMPIQ_HEADLESS=1.
        if (Environment.GetEnvironmentVariable("HAMPIQ_HEADLESS") == "1")
            Settings.Headless = true;

        // Permite apuntar a otra URL del frontend (p. ej. otro puerto de Vite) sin
        // editar appsettings.json: HAMPIQ_BASE_URL=http://localhost:5174.
        var baseUrl = Environment.GetEnvironmentVariable("HAMPIQ_BASE_URL");
        if (!string.IsNullOrWhiteSpace(baseUrl))
            Settings.BaseUrl = baseUrl;

        // Permite ampliar el timeout de las esperas explícitas sin editar appsettings.json.
        // Útil cuando la app se sirve por un enlace público (túnel): el servidor de
        // desarrollo de Vite tarda más en cargar sus módulos a través de la red.
        // Ej.: HAMPIQ_WAIT_TIMEOUT=45
        var waitTimeout = Environment.GetEnvironmentVariable("HAMPIQ_WAIT_TIMEOUT");
        if (int.TryParse(waitTimeout, out var seconds) && seconds > 0)
            Settings.WaitTimeoutSeconds = seconds;
    }
}
