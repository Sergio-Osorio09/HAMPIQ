# Casos de uso — Pruebas automatizadas de HAMPIQ con Selenium

> **Grupo 5** · Universidad Nacional Mayor de San Marcos · Facultad de Ingeniería de Sistemas e Informática
> Pruebas funcionales automatizadas (end-to-end) sobre el proyecto **HAMPIQ** usando **Selenium WebDriver + C# (.NET) + NUnit**, ejecutables desde **Visual Studio Community**.

Este documento explica **todo** lo que hicimos: qué herramientas usamos (las mismas de las guías de laboratorio de Selenium), cómo está estructurado el proyecto de pruebas, qué hace cada caso de prueba **en función de las pantallas reales de HAMPIQ**, y cómo ejecutarlo paso a paso.

> **Actualización (avance del proyecto).** Los 4 defectos (BUG-001…004) y las 3 vulnerabilidades
> (VULN-001…003) que estas pruebas reproducían **se corrigieron**. Por eso los tests de las categorías
> `Defectos` y `Seguridad` ahora **pasan en verde** (quedan como pruebas de regresión que verifican el
> arreglo). Además se añadió **CP-16 · multi-paciente** (el médico valida el token de otra paciente y
> ve *su* historial). Total: **21 pruebas, todas en verde**. Detalle de los arreglos en el commit del
> avance (logout real con denylist de JWT, MFA/TOTP real, sesión en cookie HttpOnly + CSRF, registro
> anti-enumeración y acceso rápido que ya no inicia sesión sin credenciales).
>
> Requisitos para correrlas: backend en `:8000` con `HAMPIQ_DEMO_EMERGENCY=1` (y, recomendado,
> `HAMPIQ_DISABLE_RATELIMIT=1` porque todas las peticiones salen del proxy con la misma IP) + frontend
> en `:5173`. Los tests de MFA usan la cuenta sembrada de Rosa (`72645108` / `rosa12345`).

---

## 1. ¿Qué estamos probando?

**HAMPIQ** es una plataforma que le devuelve al paciente el control de su historia clínica. De todas sus funciones, automatizamos los **tres flujos más importantes** del sistema:

| Caso | Código de Uso | Pantalla de HAMPIQ | Por qué es importante |
|------|---------------|--------------------|------------------------|
| **CP-01 · Inicio de sesión** | CU-02 | `Auth` (formulario de login) | Es la puerta de entrada: sin autenticación válida no hay acceso al historial. |
| **CP-02 · Generación de token médico** | CU-03 | `Share` (Compartir acceso) | Es la función estrella: el paciente comparte su historial con un token temporal `HMPQ-XXXX-XXXX`. |
| **CP-03 · Modo emergencia** | CU-05 | `Emergency` (sin login) | Permite a personal de emergencia ver **solo** los datos vitales del paciente vía QR/código. |

Cada caso prueba el **flujo principal** (camino feliz) y un **flujo alterno** (manejo de error), igual que la estructura del documento de casos de prueba.

---

## 2. Herramientas utilizadas (según las guías de laboratorio)

Estas son exactamente las herramientas que se enseñan en los laboratorios de Selenium (Lab 1 y Lab 2):

| Herramienta | Para qué sirve |
|-------------|----------------|
| **Selenium WebDriver** | Automatiza un navegador real (Chrome): hace clics, escribe en campos, lee textos. Traduce el código C# a llamadas que entiende el driver del navegador (protocolo W3C). |
| **C# (.NET 9)** | Lenguaje en el que escribimos las pruebas, interpretado por Visual Studio. |
| **NUnit + NUnit3TestAdapter** | Framework de pruebas: define los `[Test]`, los descubre y los corre desde el *Explorador de pruebas* de Visual Studio. |
| **FluentAssertions** | Permite escribir las verificaciones de forma natural y legible: `codigo.Should().MatchRegex(...)`. |
| **Selenium Manager** | Incluido en Selenium 4.6+. **Descarga automáticamente el ChromeDriver** correcto; ya no hay que bajar `chromedriver.exe` a mano. |
| **Microsoft.Extensions.Configuration** | Lee `appsettings.json` para configurar navegador, URL y timeouts sin tocar el código (igual que en el Lab 2). |

### Patrones aplicados (del Laboratorio 2)

- **Page Object Pattern (POP):** cada pantalla de HAMPIQ tiene una clase que encapsula sus elementos y acciones (`LoginPage`, `SharePage`, `EmergencyPage`, …). Los tests quedan limpios y, si la interfaz cambia, solo se actualiza el Page Object, no los tests.
- **`UiTestContext : IDisposable`:** administra el ciclo de vida del navegador. Cada test crea su propio contexto con `using`, de modo que el navegador se abre y se **cierra (`Driver.Quit()`)** automáticamente, evitando instancias colgadas en memoria.
- **`WebDriverFactory`:** crea el driver del navegador indicado en `appsettings.json` (chrome/edge/firefox).
- **`TestBase` + `appsettings.json`:** la configuración se lee una sola vez (`[OneTimeSetUp]`) y se comparte con todas las clases de prueba.
- **Esperas explícitas (`WebDriverWait`):** en lugar de `Thread.Sleep`, esperamos a que cada elemento aparezca/sea clickeable. Esto da **estabilidad**: el test funciona aunque la SPA tarde en renderizar o el backend en responder (que es justo el problema de inestabilidad que muestra el Lab 1).

---

## 3. El reto de los selectores y nuestra solución (`data-testid`)

En las guías, la página de práctica tenía elementos con `id` (`By.Id("NormalWeb")`). **HAMPIQ no tiene `id` ni `name`** en su HTML: usa estilos en línea, y sus elementos solo se distinguen por el texto visible.

Para tener selectores **estables** (que no se rompan si cambia el estilo o el texto), añadimos a HAMPIQ el atributo estándar de pruebas **`data-testid`** en los elementos clave. Es un cambio mínimo y aditivo (no altera el comportamiento ni la apariencia). Así, en Selenium localizamos por:

```csharp
By.CssSelector("[data-testid='login-submit']")
```

que es el equivalente moderno y robusto al `By.Id` de las guías.

### `data-testid` agregados a HAMPIQ

| Pantalla / archivo | `data-testid` | Elemento |
|--------------------|---------------|----------|
| `Landing.tsx` | `landing-login`, `landing-emergency` | Botones "Iniciar sesión" y "🚑 Emergencia" |
| `Auth.tsx` | `login-dni`, `login-password`, `login-submit`, `login-error` | Campos y botón del login + mensaje de error |
| `Sidebar.tsx` | `nav-share`, `sidebar-username`, `logout` | Navegación, nombre del usuario y cerrar sesión |
| `Dashboard.tsx` | `patient-dashboard` | Contenedor del panel del paciente |
| `Share.tsx` | `share-duration-{15\|30\|60\|240}`, `share-uses-{1\|3\|5\|10}`, `share-generate`, `share-token-code` | Opciones, botón generar y código del token |
| `Emergency.tsx` | `emg-scan`, `emg-code`, `emg-submit`, `emg-error`, `emg-vitals`, `emg-blood-group`, `emg-allergies` | Escaneo, código, datos vitales |
| `Toast.tsx` | `toast` | Notificación de confirmación |

---

## 4. Estructura del proyecto de pruebas

```
Casos_de_uso/
├─ HampiqUiTests.sln               ← Solución que se abre en Visual Studio
├─ README.md                       ← Este documento
├─ CASOS_DE_PRUEBA_Grupo5.docx     ← Documento de casos de prueba y evidencia
├─ Evidencias/                     ← Capturas generadas al ejecutar los tests
└─ HampiqUiTests/
   ├─ HampiqUiTests.csproj
   ├─ appsettings.json             ← Navegador, URL base, timeout, headless
   ├─ TestBase.cs                  ← Lee la configuración (OneTimeSetUp)
   ├─ Config/TestSettings.cs       ← Modelo de configuración
   ├─ Factories/WebDriverFactory.cs← Crea el driver (chrome/edge/firefox)
   ├─ Support/UiTestContext.cs     ← Ciclo de vida del navegador (IDisposable) + captura de evidencia
   ├─ PageObjects/
   │  ├─ BasePage.cs               ← Esperas explícitas + localización por data-testid
   │  ├─ LandingPage.cs            RegisterPage.cs
   │  ├─ LoginPage.cs              DoctorHomePage.cs   AdminPanelPage.cs
   │  ├─ PatientDashboardPage.cs   DoctorAccessPage.cs
   │  ├─ SharePage.cs              MedicinesPage.cs    AuditPage.cs
   │  ├─ EmergencyPage.cs          ProfilePage.cs
   │  └─ ...
   └─ Tests/
      ├─ LoginTests.cs             ← CP-01 (CU-02)
      ├─ ShareTokenTests.cs        ← CP-02, CP-07 (CU-03)
      ├─ EmergencyTests.cs         ← CP-03 (CU-05)
      ├─ RegisterTests.cs          ← CP-04 (CU-01)
      ├─ LoginRolesTests.cs        ← CP-05, CP-06 (CU-02)
      ├─ DoctorAccessTests.cs      ← CP-08 (CU-04)
      ├─ MedicinesTests.cs         ← CP-09 (soporte)
      ├─ AuditTests.cs             ← CP-10 (soporte)
      ├─ DefectosTests.cs          ← BUG-001..004 (reporte QA · fallan a propósito)
      └─ SeguridadTests.cs         ← VULN-001..003 (vulnerabilidades · fallan a propósito)
```

---

## 5. Los casos de prueba explicados en función de HAMPIQ

> 📄 **Documentación detallada de cada prueba** (objetivo, precondiciones, pasos, datos, resultado esperado/obtenido y evidencia con capturas): ver **[DOCUMENTACION_PRUEBAS.md](DOCUMENTACION_PRUEBAS.md)**.

### CP-01 · Inicio de sesión (CU-02) — `LoginTests.cs`

**Flujo principal — `Login_ConCredencialesValidas_RedirigeAlDashboard`**
1. Abre HAMPIQ (landing) y pulsa **"Iniciar sesión"**.
2. Escribe el DNI `45872136` y la contraseña `hampiq123` (credenciales de demo del paciente) y pulsa **"Ingresar"**.
3. **Verifica** que aparece el panel del paciente (`patient-dashboard`) y que la barra lateral muestra el nombre **"Juan Carlos Pérez"**.

**Flujo alterno — `Login_ConCredencialesInvalidas_MuestraMensajeDeError`**
1. Igual, pero con una contraseña incorrecta.
2. **Verifica** que el sistema muestra exactamente: *"DNI o contraseña incorrectos."* y **no** deja entrar.

> Esto valida la autenticación contra el backend real (`POST /api/auth/login`) y el ruteo por rol del store de HAMPIQ.

### CP-02 · Generación de token médico (CU-03) — `ShareTokenTests.cs`

**Flujo principal — `GenerarToken_ConDuracionYUsos_CreaTokenConFormatoValido`**
1. Inicia sesión como paciente.
2. En la barra lateral entra a **"Compartir acceso"** (`nav-share`).
3. Elige **duración = 30 min** y **usos = 1**, y pulsa **"Generar token"**.
4. **Verifica** que:
   - aparece el toast *"Token generado y almacenado con TTL."*, y
   - el código cumple el formato oficial `HMPQ-XXXX-XXXX` (regex `^HMPQ-[A-Z0-9]{4}-[A-Z0-9]{4}$`).

> Esto valida la regla de negocio central de HAMPIQ: el paciente genera un token temporal con TTL y usos limitados (`POST /api/tokens`), con un código generado por CSPRNG en el backend.

### CP-03 · Modo emergencia (CU-05) — `EmergencyTests.cs`

**Flujo principal — `Emergencia_SimularEscaneoQr_MuestraSoloDatosVitales`**
1. Desde la landing pulsa **"🚑 Emergencia"** (no requiere login).
2. Pulsa **"Simular escaneo de QR"**.
3. **Verifica** que aparece la tarjeta de datos vitales con **Grupo sanguíneo = "O+"** y alergias que contienen **"Penicilina"**.

> ⚠️ Este flujo necesita que el backend corra con `HAMPIQ_DEMO_EMERGENCY=1` (ver §6), porque el código de emergencia es aleatorio por paciente y la pantalla es previa al login; ese modo permite que el botón "Simular escaneo de QR" resuelva el código del paciente semilla.

**Flujo alterno — `Emergencia_CodigoInvalido_MuestraErrorYNoRevelaDatos`**
1. Igual, pero ingresa el código inexistente `EMG-00000000` y pulsa **"Ver"**.
2. **Verifica** que se muestra el error *"Código de emergencia inválido…"* y que **no** se revela ningún dato vital.

> Esto valida la promesa de seguridad de HAMPIQ: en emergencia solo se expone el subconjunto vital y nunca con un código inválido.

### CP-04 · Registro con validación RENIEC (CU-01) — `RegisterTests.cs`

**Flujo principal — `Registro_ValidarDniRenec_AutocompletaDatos`**: en *Crear cuenta*, ingresa un DNI y pulsa **"Validar"**; el sistema consulta RENIEC y **autocompleta** los datos oficiales (DNI `08456712` → *Pedro Antonio Huamán Soto*).
**Flujo alterno — `Registro_DniConFormatoInvalido_MuestraError`**: un DNI sin 8 dígitos muestra *"El DNI debe tener exactamente 8 dígitos."*

> Valida la integración con RENIEC (CU-01). Se prueba la verificación de identidad (idempotente) y no la creación de la cuenta, para que la prueba sea re-ejecutable.

### CP-05 · Login de Médico (CU-02) — `LoginRolesTests.cs`
Login `40221785 / medico123` → llega a la **pantalla de inicio del médico**. Valida el ruteo por rol.

### CP-06 · Login de Administrador (CU-02) — `LoginRolesTests.cs`
Login `10000001 / admin123` → llega al **panel general** del administrador.

### CP-07 · Revocar token (CU-03) — `ShareTokenTests.cs`
Genera un token y pulsa **"Revocar"** → toast *"Token revocado. El acceso fue invalidado."* Valida que el paciente puede invalidar un acceso al instante.

### CP-08 · Acceso del médico por token (CU-04) — `DoctorAccessTests.cs`
E2E **entre roles**: el paciente genera un token y cierra sesión; el médico inicia sesión, entra a **"Acceso por token"**, ingresa el código y **accede al historial** (*"Acceso autorizado al historial de Juan Carlos Pérez"*). Valida CU-04.

### CP-09 · Buscar medicina + comparador (soporte 5.3) — `MedicinesTests.cs`
Busca **"Paracetamol"**, abre el resultado y ve el **comparador de farmacias** ordenado por precio, con la más barata marcada **"MÁS BARATO"**.

### CP-10 · Auditoría de accesos (soporte 5.4) — `AuditTests.cs`
El paciente entra a **"Auditoría de accesos"** y ve la tabla con al menos un registro inmutable.

---

## 6. Requisitos y cómo ejecutarlo

### Requisitos
- **Visual Studio Community 2022 (17.12+) o 2026** con la carga **".NET desktop development"**.
- **.NET SDK 9** (incluido en Visual Studio actual).
- **Google Chrome** instalado (el driver se descarga solo con Selenium Manager).
- **Node.js 20+** y **Python 3.11+** (para levantar HAMPIQ).

> Las pruebas corren contra HAMPIQ **en ejecución**. Hay que levantar el backend y el frontend antes de correr los tests.

### Paso 1 — Levantar el backend de HAMPIQ (con modo emergencia demo)
```powershell
cd backend
python -m venv .venv                                           # solo la 1ª vez
.\.venv\Scripts\python.exe -m pip install -r requirements.txt  # solo la 1ª vez
$env:HAMPIQ_DEMO_EMERGENCY = "1"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8000
```
El backend queda en `http://127.0.0.1:8000`. La variable `HAMPIQ_DEMO_EMERGENCY=1` habilita el escaneo de QR de demostración para CP-03.

### Paso 2 — Levantar el frontend de HAMPIQ
```powershell
cd frontend
npm install        # solo la 1ª vez
npm run dev
```
El frontend queda en `http://localhost:5173` (la URL configurada en `appsettings.json`).

### Paso 3 — Ejecutar las pruebas en Visual Studio Community
1. Abre **`Casos_de_uso/HampiqUiTests.sln`**.
2. Espera a que Visual Studio restaure los paquetes NuGet (Selenium, NUnit, FluentAssertions).
3. Menú **Prueba → Explorador de pruebas**.
4. Pulsa **Ejecutar todas**. Se abrirá Chrome y verás los 5 tests ejecutarse. Al terminar deben quedar todos en verde.

> **Alternativa por consola:** desde `Casos_de_uso/` ejecuta `dotnet test`.

---

## 7. Configuración (`appsettings.json`)

```json
{
  "AutomationSettings": {
    "Browser": "chrome",          // "chrome" | "edge" | "firefox"
    "BaseUrl": "http://localhost:5173",
    "WaitTimeoutSeconds": 15,
    "Headless": false             // true para ejecutar sin ventana (CI)
  }
}
```

Cambia `Browser` a `edge` o `firefox` para correr en otro navegador (igual que el Lab 2). También puedes forzar headless con la variable de entorno `HAMPIQ_HEADLESS=1` sin editar el archivo.

---

## 8. Resultado de la ejecución

Ejecutamos la batería contra HAMPIQ en marcha y el resultado fue **13/13 pruebas correctas** (10 casos · flujos principal y alterno):

| Test | Caso | Resultado |
|------|------|-----------|
| `Login_ConCredencialesValidas_RedirigeAlDashboard` | CP-01 principal | ✅ Correcto |
| `Login_ConCredencialesInvalidas_MuestraMensajeDeError` | CP-01 alterno | ✅ Correcto |
| `GenerarToken_ConDuracionYUsos_CreaTokenConFormatoValido` | CP-02 principal | ✅ Correcto |
| `Emergencia_SimularEscaneoQr_MuestraSoloDatosVitales` | CP-03 principal | ✅ Correcto |
| `Emergencia_CodigoInvalido_MuestraErrorYNoRevelaDatos` | CP-03 alterno | ✅ Correcto |
| `Registro_ValidarDniRenec_AutocompletaDatos` | CP-04 principal | ✅ Correcto |
| `Registro_DniConFormatoInvalido_MuestraError` | CP-04 alterno | ✅ Correcto |
| `Login_Medico_RedirigeAInicioMedico` | CP-05 | ✅ Correcto |
| `Login_Admin_RedirigeAlPanel` | CP-06 | ✅ Correcto |
| `RevocarToken_DejaElTokenInvalidado` | CP-07 | ✅ Correcto |
| `MedicoValidaTokenDelPaciente_AccedeAlHistorial` | CP-08 | ✅ Correcto |
| `BuscarMedicina_MuestraComparadorDeFarmacias` | CP-09 | ✅ Correcto |
| `Paciente_ConsultaAuditoria_VeRegistros` | CP-10 | ✅ Correcto |

Las capturas de evidencia se guardan en `Evidencias/` (se generan automáticamente al definir la variable de entorno `HAMPIQ_EVIDENCE_DIR`) y están incrustadas en **`CASOS_DE_PRUEBA_Grupo5.docx`**.

> El documento `CASOS_DE_PRUEBA_Grupo5.docx` incluye además **5 casos de prueba diseñados (CP-11 a CP-15)** documentados como **pendientes de automatización** (registros clínicos del médico, medicina fuera de catálogo, tarjeta de emergencia y cierre de sesión por dispositivo).

---

## 9. Defectos encontrados (QA)

Además de verificar los flujos correctos, se usó Selenium como **herramienta de caza de errores**. Estas pruebas (categoría **`Defectos`**, archivo `Tests/DefectosTests.cs`) afirman el comportamiento **correcto esperado**, por lo que **fallan a propósito** mientras el defecto exista: en el Explorador de pruebas salen en **rojo**, y cada rojo = un bug reproducido. Los 13 casos funcionales siguen en verde.

| Bug | Severidad | Tipo | Descripción | Prueba |
|-----|-----------|------|-------------|--------|
| **BUG-001** | 🔴 Alta | Seguridad | El cierre de sesión no invalida el token: tras «Cerrar sesión», el JWT anterior sigue autorizando `/api/me` (200 en vez de 401). | `BUG001_LogoutNoInvalidaElTokenEnElServidor` |
| **BUG-002** | 🟠 Media | Funcional | Registro: al cambiar el DNI tras validarlo, el panel «IDENTIDAD VERIFICADA» sigue mostrando la identidad anterior. | `BUG002_RegistroConservaIdentidadAlCambiarDni` |
| **BUG-003** | 🟠 Media | Seguridad | La verificación en dos pasos (MFA) es cosmética: activarla no exige un segundo factor en el siguiente login. | `BUG003_MfaEsCosmetico` |
| **BUG-004** | 🟠 Media | UI/Funcional | Botones sin funcionalidad en «Mi perfil» (Cambiar contraseña, Descargar historial, Desactivar cuenta…): no hacen nada al pulsarlos. | `BUG004_BotonCambiarContrasenaSinFuncionalidad` |

Hallazgos adicionales documentados (sin automatizar): **BUG-005** (datos de perfil hardcodeados) y **BUG-006** (generación de tokens sin límite de tasa).

**Ejecutar solo la caza de errores:** `dotnet test --filter "TestCategory=Defectos"` (los 4 fallan = 4 bugs reproducidos). Para excluirlos y correr solo lo verde: `dotnet test --filter "TestCategory!=Defectos"`.

El detalle completo (pasos, esperado vs. obtenido y evidencia) está en `CASOS_DE_PRUEBA_Grupo5.docx` (Parte 3) y en [`DOCUMENTACION_PRUEBAS.md`](DOCUMENTACION_PRUEBAS.md).

---

## 10. Análisis de vulnerabilidades (seguridad)

Se intentó **romper HAMPIQ** desde la óptica de seguridad. Las pruebas (categoría **`Seguridad`**, `Tests/SeguridadTests.cs`) afirman el comportamiento **seguro esperado** y por tanto **fallan a propósito** mientras la vulnerabilidad exista.

| Vuln | Severidad | Tipo | Descripción | Prueba |
|------|-----------|------|-------------|--------|
| **VULN-001** | 🟠 Media | Enumeración | El registro revela si un DNI ya tiene cuenta («Ya existe una cuenta»), permitiendo enumerar usuarios. | `VULN001_EnumeracionDeCuentasEnRegistro` |
| **VULN-002** | 🟠 Media | Sesión / XSS | El JWT se guarda en `localStorage`, legible por JavaScript (no HttpOnly) → robable ante un XSS. | `VULN002_TokenDeSesionAccesiblePorJavaScript` |
| **VULN-003** | 🔴 Alta (prod) | Control de acceso | La landing permite iniciar sesión como **Administrador** con un clic, sin credenciales (credenciales demo embebidas). | `VULN003_AccesoAdminSinCredenciales` |

Hallazgos documentados: **VULN-004** (política de contraseñas débil, solo longitud), **VULN-005** (posible doble uso de token por condición de carrera, latente en PostgreSQL) y **VULN-006** (rate-limit en memoria por proceso, eludible con varios workers).

> **Contexto honesto:** el backend ya fue endurecido antes (RBAC, aislamiento entre pacientes/IDOR, inyección SQL, validación de JWT, cabeceras de seguridad, tokens con CSPRNG); estos son los hallazgos que **sobreviven** a ese endurecimiento. Se revisaron y descartaron falsos positivos: `buyUrl` codifica con `encodeURIComponent` (sin XSS/redirect) y CORS usa orígenes específicos (sin comodín).

**Ejecutar solo el análisis de seguridad:** `dotnet test --filter "TestCategory=Seguridad"` (los 3 fallan = 3 vulnerabilidades reproducidas).

Estado global de la batería tras el avance: **todas las pruebas en verde**. Los 4 defectos
(BUG-001…004) y las 3 vulnerabilidades (VULN-001…003) fueron **corregidos**, por lo que sus
pruebas ahora afirman el comportamiento correcto/seguro y quedan como **regresión** (verde =
arreglo verificado). Los tests que antes «fallaban a propósito» ya **no** lo hacen.

---

## 11. Batería de Control de Calidad (CC-01…CC-06)

Para el **Plan de Control de Calidad de Software** (Grupo 5) se seleccionó una **batería curada de
6 pruebas** con las funciones más importantes del proyecto, equilibrando **funcionalidad correcta**
y **seguridad/vulnerabilidades**. Está en `Tests/ControlCalidadTests.cs` (categoría `ControlCalidad`)
y cada prueba genera su captura de evidencia (`Evidencias/CC-0X-*.png`).

| Código | Prueba | Tipo | Caso de uso |
|--------|--------|------|-------------|
| **CC-01** | `CC01_Login_PacienteValido_AccedeASuPanel` | Funcional | CU-02 |
| **CC-02** | `CC02_CompartirAcceso_GeneraTokenTemporalConFormatoValido` | Funcional | CU-03 |
| **CC-03** | `CC03_Emergencia_SoloExponeDatosVitales` | Funcional | CU-05 |
| **CC-04** | `CC04_Seguridad_SesionNoAccesibleDesdeJavaScript` | Seguridad | Transversal |
| **CC-05** | `CC05_Seguridad_LogoutInvalidaLaSesionEnServidor` | Seguridad | CU-02 |
| **CC-06** | `CC06_Seguridad_AccesoRapidoNoConcedeAdminSinLogin` | Seguridad | CU-02 |

**Ejecutar solo la batería CC:** `dotnet test --filter "TestCategory=ControlCalidad"` (6/6 verde, ~37 s).

> El documento formal del plan (objetivos, estándares, roles, hitos, KPIs, paso a paso y evidencia
> embebida) está en **`PLAN_DE_CONTROL_DE_CALIDAD_Grupo5.docx`** y su espejo **`PLAN_DE_CONTROL_DE_CALIDAD.md`**.

---

## 12. Notas y limitaciones
- HAMPIQ usa **datos de demostración (mock)**; las credenciales y los datos vitales son fijos de la semilla del backend.
- Cada ejecución de CP-02 genera un token nuevo (se acumulan en la BD SQLite local; no afecta a las pruebas).
- Las pruebas corren de forma **secuencial**. Para ejecutarlas en paralelo (como en el Lab 2) se puede añadir `[Parallelizable(ParallelScope.Fixtures)]`; dado que comparten la misma cuenta de paciente, lo dejamos secuencial para máxima estabilidad.
