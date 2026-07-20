# Plan de Control de Calidad de Software — HAMPIQ

> **Grupo 5** · Universidad Nacional Mayor de San Marcos · Facultad de Ingeniería de Sistemas e Informática
> Documento formal de **Control de Calidad de Software** aplicado al proyecto **HAMPIQ**.
> Elaborado a partir de la plantilla *IC — Software Quality Control Plan* y de la guía *Plan de Calidad de un Proyecto de Software*, adaptadas al estado real del proyecto.

| | |
|---|---|
| **Nombre del proyecto** | HAMPIQ — Plataforma de historia clínica centrada en el paciente |
| **ID del proyecto** | HAMPIQ-QC-G5 |
| **Versión del documento** | 1.0 |
| **Fecha de emisión** | 20/07/2026 |
| **Rama del repositorio** | `feat/mobile-responsive-ui` (rama más actualizada del avance) |
| **Alcance** | Pruebas funcionales y de seguridad end-to-end con Selenium WebDriver + C# (NUnit) |

---

## 1. Control de documentos

| Campo | Detalle |
|-------|---------|
| **Nombre del archivo** | `PLAN_DE_CONTROL_DE_CALIDAD_Grupo5.docx` / `PLAN_DE_CONTROL_DE_CALIDAD.md` |
| **ID del documento** | HAMPIQ-QC-G5-v1.0 |
| **Propietario del documento** | Grupo 5 — Control de Calidad |
| **Fecha de emisión** | 20/07/2026 |
| **Fecha de último guardado** | 20/07/2026 |
| **Ubicación** | `Casos_de_uso/` del repositorio HAMPIQ |

## 2. Historial de versiones

| Versión | Fecha | Descripción del cambio | Autor |
|---------|-------|------------------------|-------|
| 1.0 | 20/07/2026 | Versión inicial del Plan de Control de Calidad. Se define el marco de calidad y se documenta la batería curada de 6 pruebas (CC-01…CC-06) ejecutada sobre el avance del proyecto (hardening de seguridad, MFA/TOTP, cookie HttpOnly, logout con denylist). | Grupo 5 |

## 3. Aprobaciones del documento

| Rol | Nombre | Responsabilidad principal | Firma / Fecha |
|-----|--------|---------------------------|---------------|
| Gerente de Garantía de Calidad (QA Lead) | **Sergio Alejandro Osorio Montenegro** | Responsable del proceso global de control de calidad | ______ / 20-07-2026 |
| Gerente de Proyectos | **Alexander Cesar Villanueva** | Planificación y gestión de las actividades de prueba | ______ / 20-07-2026 |
| Analista de Pruebas | **Abigail Yomela Llana Osorio** | Diseño de casos de prueba y trazabilidad con los casos de uso | ______ / 20-07-2026 |
| Desarrollador / Automatización | **Leonardo Panta Labán** | Implementación de la automatización Selenium y Page Objects | ______ / 20-07-2026 |
| Analista de Seguridad (QA de seguridad) | **Rodrigo Davalos Benito** | Pruebas de vulnerabilidades y verificación del endurecimiento | ______ / 20-07-2026 |

---

## 4. Descripción general del plan de control de calidad

HAMPIQ es una plataforma que **le devuelve al paciente el control de su historia clínica**: puede compartirla con un médico mediante un token temporal, exponer solo sus datos vitales en una emergencia y auditar cada acceso. Como se trata de **datos de salud sensibles**, la calidad no es solo funcional: la **seguridad** es un atributo de calidad de primer orden.

Este plan describe **cómo se verifica y se mantiene la calidad** de HAMPIQ, con foco en la etapa de **control de calidad** (ejecución de pruebas, detección de defectos y verificación de correcciones). La siguiente tabla resume sus componentes, según la plantilla IC:

| Métrica / Especificación | Detalle en HAMPIQ |
|--------------------------|-------------------|
| **Objetivos del control de calidad** | Garantizar que los casos de uso núcleo (autenticación, compartir acceso, emergencia) funcionan correctamente y que los datos clínicos están protegidos (sesión no robable, invalidación real de sesión, sin acceso privilegiado sin credenciales). Reducir a **cero** los defectos y vulnerabilidades de severidad Alta abiertos. |
| **Pasos del control de calidad** | (1) Análisis de requisitos y casos de uso → (2) diseño de casos de prueba → (3) automatización con Selenium (Page Object Pattern) → (4) ejecución con backend y frontend en marcha → (5) captura de evidencia → (6) reporte de defectos/vulnerabilidades → (7) verificación de las correcciones con pruebas de regresión. |
| **Responsabilidades del control de calidad** | Definidas en la sección 3 y 7. El QA Lead coordina; el Gerente de Proyectos programa; el Analista de Pruebas diseña; el Desarrollador de automatización implementa; el Analista de Seguridad prueba las vulnerabilidades. |
| **Estándares documentados** | ISO/IEC 25010 (modelo de calidad del producto), OWASP Top 10 y OWASP ASVS (seguridad), Page Object Pattern y esperas explícitas (buenas prácticas de automatización Selenium), convención `data-testid` para selectores estables. |
| **Pruebas de control de calidad** | Batería curada de **6 pruebas end-to-end** (CC-01…CC-06): 3 de funcionalidad correcta de los casos de uso núcleo + 3 de seguridad/vulnerabilidades. Complementadas por la suite de regresión completa (funcionales, defectos corregidos y vulnerabilidades cerradas) y por las pruebas unitarias del backend (`pytest`) y la CI de GitHub Actions. |
| **Proceso de cambio del control de calidad** | Cada cambio se registra en Git (rama `feat/…`) y se refleja en el *Historial de versiones* (sección 2). Un defecto detectado se documenta como BUG/VULN, se corrige, y la prueba que lo reproducía se conserva como **prueba de regresión** que ahora debe pasar en verde. |
| **KPI del control de calidad** | Ver sección 11: % de pruebas en verde, defectos/vulnerabilidades abiertos por severidad, cobertura de casos de uso, tiempo de ejecución de la batería. |

---

## 5. Estándares de calidad

El plan se apoya en estándares del sector, aplicados al contexto de una plataforma de salud:

- **ISO/IEC 25010 — Modelo de calidad del producto de software.** Se priorizan las características de **Funcionalidad** (adecuación funcional), **Seguridad** (confidencialidad, integridad, no repudio, autenticidad) y **Fiabilidad**.
- **OWASP Top 10 / OWASP ASVS.** Referencia para las pruebas de seguridad: control de acceso roto, exposición de datos sensibles, gestión de sesión, autenticación.
- **Buenas prácticas de automatización de pruebas (Selenium).** Page Object Pattern, esperas explícitas (`WebDriverWait`) en vez de `Thread.Sleep`, y selectores estables por `data-testid`.
- **Trazabilidad requisito → caso de uso → caso de prueba.** Cada prueba se vincula a un caso de uso (CU-0X) del documento de análisis (`Hampiq_DAS_v1.0.pdf`).

---

## 6. Objetivos de calidad

Objetivos específicos y medibles del control de calidad para este avance:

| # | Objetivo de calidad | Criterio de éxito (medible) | Estado |
|---|---------------------|------------------------------|--------|
| OC-1 | Los casos de uso núcleo funcionan correctamente. | CC-01, CC-02 y CC-03 en verde. | ✅ Cumplido (3/3) |
| OC-2 | La sesión del paciente no es robable ante un XSS. | El JWT no es accesible por JavaScript (CC-04 en verde). | ✅ Cumplido |
| OC-3 | El cierre de sesión invalida realmente la sesión. | `GET /api/me` tras logout responde 401 (CC-05 en verde). | ✅ Cumplido |
| OC-4 | Ningún acceso privilegiado sin credenciales. | El acceso rápido no abre el panel admin sin login (CC-06 en verde). | ✅ Cumplido |
| OC-5 | Cero defectos/vulnerabilidades de severidad Alta abiertos. | BUG-001 y VULN-003 (Alta) verificados como corregidos. | ✅ Cumplido |
| OC-6 | La batería es estable y repetible. | 6/6 pruebas en verde en ejecuciones sucesivas, sin *flaky tests*. | ✅ Cumplido (6/6, 37 s) |

---

## 7. Roles y responsabilidades de calidad

| Rol | Integrante | Responsabilidades |
|-----|-----------|-------------------|
| **Gerente de Garantía de Calidad** | Sergio Alejandro Osorio Montenegro | Responsable del proceso global de control de calidad del proyecto/producto; consolidación de resultados y del presente documento. |
| **Gerente de Proyectos** | Alexander Cesar Villanueva | Programa y gestiona las actividades de control de calidad; define los hitos y el cronograma de pruebas. |
| **Analista de Pruebas** | Abigail Yomela Llana Osorio | Diseña los casos de prueba, define datos de entrada y resultados esperados, y mantiene la trazabilidad con los casos de uso. |
| **Desarrollador / Automatización** | Leonardo Panta Labán | Desarrolla y mantiene la automatización Selenium (Page Objects, fixtures) y los selectores `data-testid`. |
| **Analista de Seguridad** | Rodrigo Davalos Benito | Ejecuta las pruebas de vulnerabilidad, verifica el endurecimiento del backend y clasifica hallazgos por severidad. |

---

## 8. Entregas y procesos sujetos a revisión de calidad

| Entrega o proceso a revisar | Detalles de la revisión de calidad |
|-----------------------------|-------------------------------------|
| **Análisis de requisitos** | Trazabilidad de cada caso de uso (CU-01…CU-05) a al menos un caso de prueba. |
| **Planificación de pruebas** | Selección de las 6 funciones más importantes y equilibrio funcional/seguridad. |
| **Diseño de prueba** | Casos CC-01…CC-06 con objetivo, precondiciones, datos, pasos y resultado esperado. |
| **Ejecución de pruebas e informe de defectos** | Ejecución con backend y frontend en marcha; captura de evidencia; reporte de BUG/VULN. |
| **Pruebas de repetición y regresión** | Los tests que reprodujeron BUG-001…004 y VULN-001…003 se conservan como regresión (verde = corregido). |
| **Pruebas de aceptación del usuario (UAT)** | Verificación manual de los flujos en la interfaz responsive (móvil y escritorio). |
| **Pruebas de integración continua (CI)** | GitHub Actions ejecuta la suite en cada *push* (ver `.github/workflows`). |

---

## 9. Hitos del control de calidad

| Proceso de control de calidad | Hito | Responsable | Documentación |
|-------------------------------|------|-------------|---------------|
| Análisis de requisitos | Trazabilidad requisito → caso de prueba completada | Analista de Pruebas | `Hampiq_DAS_v1.0.pdf`, este documento |
| Diseño de pruebas | Batería de 6 pruebas curadas definida (CC-01…CC-06) | Analista de Pruebas | `Tests/ControlCalidadTests.cs` |
| Automatización | Fixture Selenium implementado y compilando | Desarrollador / Automatización | `HampiqUiTests/` |
| Ejecución | Batería ejecutada con evidencia (6/6 verde) | QA Lead | `Evidencias/CC-0X-*.png` |
| Verificación de seguridad | Defectos y vulnerabilidades Alta verificados como cerrados | Analista de Seguridad | Sección 10, `DefectosTests.cs`, `SeguridadTests.cs` |
| Regresión / CI | Suite en verde en GitHub Actions | Gerente de Proyectos | `.github/workflows` |

---

## 10. Pruebas de control de calidad ejecutadas (CC-01 … CC-06)

Batería curada de **las 6 pruebas más importantes**, elegidas para este plan. Cubren, de forma equilibrada, **3 funciones que deben operar correctamente** (casos de uso núcleo) y **3 posibles vulnerabilidades** (verificadas como cerradas tras el endurecimiento del avance).

Cada prueba se automatizó con **Selenium WebDriver + C# (NUnit)** en `Tests/ControlCalidadTests.cs`, localizando los elementos por `data-testid` y generando su captura de evidencia. Se ejecutan de forma aislada con:

```powershell
dotnet test --filter "TestCategory=ControlCalidad"
```

### Resumen de ejecución

| # | Código | Prueba | Tipo | Caso de uso | Resultado |
|---|--------|--------|------|-------------|-----------|
| 1 | **CC-01** | `CC01_Login_PacienteValido_AccedeASuPanel` | Funcional | CU-02 | ✅ Correcto |
| 2 | **CC-02** | `CC02_CompartirAcceso_GeneraTokenTemporalConFormatoValido` | Funcional | CU-03 | ✅ Correcto |
| 3 | **CC-03** | `CC03_Emergencia_SoloExponeDatosVitales` | Funcional | CU-05 | ✅ Correcto |
| 4 | **CC-04** | `CC04_Seguridad_SesionNoAccesibleDesdeJavaScript` | Seguridad | Transversal | ✅ Seguro |
| 5 | **CC-05** | `CC05_Seguridad_LogoutInvalidaLaSesionEnServidor` | Seguridad | CU-02 | ✅ Seguro |
| 6 | **CC-06** | `CC06_Seguridad_AccesoRapidoNoConcedeAdminSinLogin` | Seguridad | CU-02 | ✅ Seguro |

**Total: 6 pruebas · 6 en verde · 0 en rojo · duración 37 s.**

---

### CC-01 · Autenticación del paciente (CU-02) — funcional

| Campo | Detalle |
|-------|---------|
| **Objetivo** | Verificar que un paciente con credenciales válidas se autentica contra el backend real y llega a su panel. |
| **Precondiciones** | Backend (:8000) y frontend (:5173) en ejecución. Paciente semilla `45872136` / `hampiq123`. |
| **Datos de entrada** | DNI = `45872136`, Contraseña = `hampiq123` |
| **Resultado esperado** | Se carga el panel del paciente y la barra lateral muestra su nombre. |
| **Resultado obtenido** | ✅ Correcto — panel cargado, nombre «Juan Carlos Pérez». |

**Pasos:**

| # | Acción | Selector (`data-testid`) |
|---|--------|--------------------------|
| 1 | Abrir HAMPIQ (landing) y pulsar «Iniciar sesión». | `landing-login` |
| 2 | Escribir DNI y contraseña, pulsar «Ingresar». | `login-dni`, `login-password`, `login-submit` |
| 3 | Esperar el panel y leer el nombre. | `patient-dashboard`, `sidebar-username` |

**Evidencia:** `Evidencias/CC-01-login-correcto.png`

---

### CC-02 · Compartir acceso con token temporal (CU-03) — funcional

| Campo | Detalle |
|-------|---------|
| **Objetivo** | Verificar que el paciente genera un token temporal con el formato oficial `HMPQ-XXXX-XXXX` y se confirma su creación. |
| **Precondiciones** | Paciente autenticado (`45872136` / `hampiq123`). |
| **Datos de entrada** | Duración = `30 min`, Usos = `1` |
| **Resultado esperado** | Aparece el toast «Token generado…» y un código que cumple `^HMPQ-[A-Z0-9]{4}-[A-Z0-9]{4}$`. |
| **Resultado obtenido** | ✅ Correcto — código `HMPQ-SJBZ-7Z9U`, vigencia 30:00, 1/1 usos. |

**Pasos:**

| # | Acción | Selector (`data-testid`) |
|---|--------|--------------------------|
| 1 | Iniciar sesión como paciente. | `landing-login`, `login-submit` |
| 2 | Entrar a «Compartir acceso». | `nav-share` |
| 3 | Elegir duración 30 min y 1 uso. | `share-duration-30`, `share-uses-1` |
| 4 | Pulsar «Generar token». | `share-generate` |
| 5 | Leer el toast y el código. | `toast`, `share-token-code` |

**Evidencia:** `Evidencias/CC-02-token-generado.png`

---

### CC-03 · Acceso de emergencia limitado a datos vitales (CU-05) — funcional + límite de exposición

| Campo | Detalle |
|-------|---------|
| **Objetivo** | Verificar que un escaneo válido, **sin iniciar sesión**, expone **solo** el subconjunto vital y nunca el panel privado del paciente. |
| **Precondiciones** | Frontend en ejecución y backend con `HAMPIQ_DEMO_EMERGENCY=1`. No requiere login. |
| **Datos de entrada** | — (el código lo resuelve el endpoint demo del backend) |
| **Resultado esperado** | Tarjeta vital con grupo «O+» y alergias que incluyen «Penicilina»; **ausencia** del panel del paciente. |
| **Resultado obtenido** | ✅ Correcto — datos vitales visibles; el pie aclara «No incluye el historial clínico completo»; sin panel privado. |

**Pasos:**

| # | Acción | Selector (`data-testid`) |
|---|--------|--------------------------|
| 1 | Desde la landing, pulsar «🚑 Emergencia». | `landing-emergency` |
| 2 | Pulsar «Simular escaneo de QR». | `emg-scan` |
| 3 | Esperar la tarjeta y leer grupo y alergias. | `emg-vitals`, `emg-blood-group`, `emg-allergies` |
| 4 | Verificar que NO existe el panel privado. | `patient-dashboard` (ausente) |

**Evidencia:** `Evidencias/CC-03-emergencia-datos-vitales.png`

---

### CC-04 · La sesión no es robable por JavaScript (seguridad · VULN-002 cerrada)

| Campo | Detalle |
|-------|---------|
| **Objetivo** | Verificar que el JWT **no** vive en `localStorage`: la sesión viaja en una cookie **HttpOnly** inaccesible a scripts. |
| **Riesgo cubierto** | Robo de sesión ante un XSS (OWASP A07 — fallos de identificación/autenticación). |
| **Precondiciones** | Paciente autenticado. |
| **Resultado esperado** | `localStorage.getItem('hampiq_token')` devuelve `null`/vacío. |
| **Resultado obtenido** | ✅ Seguro — `localStorage` no contiene el JWT (sesión en cookie HttpOnly). |

**Pasos:**

| # | Acción | Detalle |
|---|--------|---------|
| 1 | Iniciar sesión como paciente. | `login-submit` |
| 2 | Leer `localStorage` desde JavaScript. | `window.localStorage.getItem('hampiq_token')` |
| 3 | Comprobar que el JWT no está presente. | resultado debe ser nulo/vacío |

**Evidencia:** `Evidencias/CC-04-sesion-httponly.png`

---

### CC-05 · El cierre de sesión invalida la sesión en el servidor (seguridad · BUG-001 cerrado)

| Campo | Detalle |
|-------|---------|
| **Objetivo** | Verificar que tras «Cerrar sesión», una petición autenticada a `GET /api/me` responde **401**: la sesión queda invalidada en el servidor (no solo borrada del navegador). |
| **Riesgo cubierto** | Reutilización de un token capturado tras el logout (OWASP A01 — control de acceso roto). |
| **Precondiciones** | Paciente autenticado. |
| **Resultado esperado** | `GET /api/me` (mismo-origen, con cookie) → **401**. |
| **Resultado obtenido** | ✅ Seguro — HTTP 401 tras cerrar sesión (denylist de `jti` + cookie limpiada). |

**Pasos:**

| # | Acción | Selector / Detalle |
|---|--------|--------------------|
| 1 | Iniciar sesión como paciente. | `login-submit` |
| 2 | Cerrar sesión y volver a la landing. | `logout`, `landing-login` |
| 3 | Llamar a `GET /api/me` con la cookie. | `fetch('/api/me', { credentials: 'include' })` |
| 4 | Verificar el código de estado. | debe ser `401` |

**Evidencia:** `Evidencias/CC-05-logout-invalida-sesion.png`

---

### CC-06 · El acceso rápido no concede admin sin credenciales (seguridad · VULN-003 cerrada)

| Campo | Detalle |
|-------|---------|
| **Objetivo** | Verificar que el botón demo «⚙️ Administrador» **no** inicia sesión con un clic: lleva al formulario de login (credenciales prellenadas), que hay que enviar. |
| **Riesgo cubierto** | Acceso administrativo sin autenticación (OWASP A01 — control de acceso roto). |
| **Precondiciones** | Sin sesión (landing). |
| **Resultado esperado** | Se muestra el login con el DNI demo `10000001` prellenado; **no** se abre el panel de administrador. |
| **Resultado obtenido** | ✅ Seguro — se llega al login prellenado; el panel admin no aparece. |

**Pasos:**

| # | Acción | Selector (`data-testid`) |
|---|--------|--------------------------|
| 1 | Abrir la landing (sin sesión). | `landing-login` (visible) |
| 2 | Pulsar «⚙️ Administrador» (acceso rápido). | `landing-quick-admin` |
| 3 | Verificar que se llega al login prellenado. | `login-dni` (valor `10000001`) |
| 4 | Verificar que NO se abre el panel admin. | `admin-panel` (ausente) |

**Evidencia:** `Evidencias/CC-06-acceso-rapido-a-login.png`

---

## 11. KPI y métricas de calidad

| KPI | Fórmula / definición | Meta | Valor actual |
|-----|----------------------|------|--------------|
| **Tasa de pruebas en verde (batería CC)** | pruebas correctas / total | 100 % | **100 % (6/6)** |
| **Cobertura de casos de uso núcleo** | CU cubiertos por la batería CC / CU núcleo | ≥ 3/3 | **3/3 (CU-02, CU-03, CU-05)** |
| **Defectos de severidad Alta abiertos** | conteo | 0 | **0** (BUG-001 corregido) |
| **Vulnerabilidades de severidad Alta abiertas** | conteo | 0 | **0** (VULN-003 corregida) |
| **Estabilidad de la batería** | ejecuciones sin *flaky* | 100 % | **100 %** |
| **Tiempo de ejecución de la batería CC** | segundos | < 60 s | **37 s** |
| **Regresión (suite completa)** | pruebas de regresión en verde | 100 % | **21/21 en verde** |

---

## 12. Cómo se obtuvieron estos resultados (paso a paso)

Reproducibilidad completa de la ejecución que generó la evidencia de la sección 10.

### Entorno

- **SO:** Windows 11 · **.NET SDK:** 9.0 · **Node.js:** 24 · **Google Chrome** (driver vía Selenium Manager).
- **Navegador de pruebas:** Chrome en modo **headless** (`--window-size=1440,900`), configurable en `appsettings.json`.

### Paso 1 — Levantar el backend (con modo emergencia y sin rate-limit para pruebas)

```powershell
cd backend
$env:HAMPIQ_DEMO_EMERGENCY = "1"      # habilita el escaneo demo (CC-03)
$env:HAMPIQ_DISABLE_RATELIMIT = "1"   # evita 429 al salir todas las peticiones de la misma IP
.\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8000
```
El backend queda en `http://127.0.0.1:8000`. Verificación: `GET /api/health` → 200; `GET /api/me` sin sesión → 401.

### Paso 2 — Levantar el frontend

```powershell
cd frontend
npm run dev
```
El frontend queda en `http://localhost:5173` y **proxya `/api` → `:8000`** (mismo-origen; la cookie de sesión HttpOnly viaja sin problemas de CORS).

### Paso 3 — Ejecutar la batería y capturar evidencia

```powershell
cd Casos_de_uso
$env:HAMPIQ_HEADLESS = "1"                                   # sin ventana (opcional)
$env:HAMPIQ_EVIDENCE_DIR = "$PWD\Evidencias"                 # activa la captura de PNG
dotnet test --filter "TestCategory=ControlCalidad"
```

Cada prueba llama a `ctx.Capturar("CC-0X-…")`, que solo guarda el PNG cuando `HAMPIQ_EVIDENCE_DIR` está definido (en una ejecución normal desde Visual Studio es un *no-op*, para no ensuciar el disco). Salida obtenida:

```
Correctas! - Con error: 0, Superado: 6, Omitido: 0, Total: 6, Duración: 37 s
```

Las capturas quedan en `Casos_de_uso/Evidencias/` con el prefijo `CC-0X`.

> **Nota (paridad con Visual Studio).** También puede abrirse `Casos_de_uso/HampiqUiTests.sln` en Visual Studio Community, ir a *Prueba → Explorador de pruebas*, filtrar por la categoría `ControlCalidad` y pulsar *Ejecutar*. En ese caso, para generar las capturas hay que definir `HAMPIQ_EVIDENCE_DIR` antes de abrir Visual Studio.

---

## Apéndices

| Apéndice | Artículo | Ubicación |
|----------|----------|-----------|
| A | Código de las 6 pruebas curadas | `Casos_de_uso/HampiqUiTests/Tests/ControlCalidadTests.cs` |
| B | Evidencia (capturas de pantalla) | `Casos_de_uso/Evidencias/CC-01…CC-06-*.png` |
| C | Documentación detallada de la suite completa | `Casos_de_uso/DOCUMENTACION_PRUEBAS.md` |
| D | Guía del proyecto de pruebas (herramientas, estructura, ejecución) | `Casos_de_uso/README.md` |
| E | Casos de prueba y evidencia (documento formal) | `Casos_de_uso/CASOS_DE_PRUEBA_Grupo5.docx` |
| F | Análisis y diseño del sistema (casos de uso) | `Hampiq_DAS_v1.0.pdf` |
| G | Integración continua | `.github/workflows/` |

### Hallazgos residuales documentados (mejora continua)

Aunque los defectos y vulnerabilidades de severidad Alta están cerrados, se mantienen abiertos como *backlog* de calidad los siguientes hallazgos de severidad Baja/Media, para futuras iteraciones:

- **VULN-004 (Media · Autenticación):** política de contraseñas basada solo en longitud (≥ 8). Recomendación: exigir complejidad y comprobar contra listas de contraseñas comunes.
- **VULN-005 (Baja · Concurrencia):** posible doble uso de un token de un solo uso por condición de carrera (decremento no atómico); latente en PostgreSQL. Recomendación: decremento atómico / bloqueo optimista.
- **VULN-006 (Baja · Rate limiting):** el límite de tasa es en memoria por proceso; con varios *workers* se elude. Recomendación: centralizar en Redis.

> Estos hallazgos se rastrean como parte del **mecanismo de retroalimentación y mejora continua** del plan (sección 4).
