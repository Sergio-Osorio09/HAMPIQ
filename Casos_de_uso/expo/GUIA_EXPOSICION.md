# Guía de exposición — Tests de Selenium de HAMPIQ (Grupo 5)

> Todo lo que necesitas para presentar los tests hoy, con plan principal, plan B para PC de aula y un respaldo por si algo falla.

---

## 0. La idea en una frase

- **La app HAMPIQ** se puede abrir **con un link** (túnel de Cloudflare) desde cualquier navegador.
- **Los tests de Selenium** NO se abren con un link: son un ejecutor **.NET** que abre Chrome y lo maneja solo. **Corren desde una máquina con .NET SDK 9 + Chrome** (idealmente **tu laptop**).

**Regla de oro:** el link es para *mostrar la app*; los *tests* se corren desde tu laptop (o se muestran con el respaldo grabado / el deck de evidencia).

---

## 0.5. Correr los tests desde OTRA laptop (tu escenario) — ¿hace falta Docker?

**No hace falta Docker.** Docker sirve para empaquetar/desplegar la app; no facilita en nada "testear desde otra laptop por un enlace". Lo que habilita eso es la **red**, no Docker. Montar Docker hoy solo agrega riesgo y tiempo.

Tu plan (app en TU PC + otra laptop con Visual Studio corre los tests) **sí funciona**, y la forma **robusta** es por **red local (LAN)**, no por el túnel público:

> **Hallazgo probado.** El túnel gratuito de Cloudflare es genial para que **una persona VEA la app** por el link (funciona perfecto). Pero para correr **Selenium headless** a través del túnel, la latencia del túnel gratuito hace que las esperas se vuelvan lentas/inestables (probado: contra el túnel las pruebas se van al límite de tiempo; contra la red local pasan 6/6 en ~35 s). Además, por el túnel hay que servir el **build de producción** (`npm run build`), no el dev server. Conclusión: **para los tests usa la red local; el túnel, solo para mostrar la app.**

### La forma recomendada (misma WiFi que la otra laptop)

1. **En TU PC**, levanta HAMPIQ expuesto a la red local:
   ```powershell
   .\Casos_de_uso\expo\1-iniciar-hampiq.ps1 -Lan
   ```
   Al final imprime algo como: `Red local (otra laptop): http://192.168.X.Y:5173`. **Anota esa IP.**

2. **En la OTRA laptop** (la que tiene Visual Studio + .NET + Chrome), con una copia del repo, corre los tests apuntando a tu PC:
   ```powershell
   .\Casos_de_uso\expo\2-correr-tests-demo.ps1 -BaseUrl http://192.168.X.Y:5173
   ```
   (o en Visual Studio: define la variable de entorno `HAMPIQ_BASE_URL=http://192.168.X.Y:5173` y ejecuta el Explorador de pruebas). El Chrome de la otra laptop maneja la app servida desde tu PC. Rápido y fiable porque la LAN se comporta como localhost.

   > Requisitos: ambas laptops en la **misma red**; el **firewall de Windows** de tu PC debe permitir el puerto 5173 (la 1ª vez Windows preguntará: acepta "Redes privadas"). Si la red del aula aísla los equipos entre sí (algunas WiFi de invitados lo hacen), usa un hotspot desde tu celular para conectar ambas laptops.

### Si NO comparten red (usar el link igual)

Si de verdad necesitas el enlace público para los tests, sirve el **build** (no el dev server) y amplía el timeout:
```powershell
# En TU PC:
cd frontend ; npm run build ; npm run preview -- --host --port 4173      # sirve el build
cloudflared tunnel --url http://127.0.0.1:4173                            # da la URL publica
# En la OTRA laptop (timeout amplio por la latencia del tunel):
$env:HAMPIQ_WAIT_TIMEOUT = "60"
.\Casos_de_uso\expo\2-correr-tests-demo.ps1 -BaseUrl https://TU-URL.trycloudflare.com
```
Aun así puede ir lento/inestable con el túnel gratuito: es el plan de último recurso. **Prefiere la LAN.**

---

## 1. Requisitos (verifícalos ANTES, no en el aula)

En la máquina que va a **correr los tests** (tu laptop):
- **.NET SDK 9** → `dotnet --version` (debe decir 9.x).
- **Google Chrome** instalado (el driver se descarga solo).
- **Node.js 20+** → `node --version`.
- **Python** con el venv del backend en `backend\.venv\` (ya existe).
- **cloudflared** (para el link) → `cloudflared --version`. *(Ya lo tienes: v2026.7.1.)*

> Si algo falta, instálalo con tiempo. En una PC de aula quizá no puedas instalar nada: por eso el plan principal es **presentar desde tu laptop**.

---

## 2. Plan A — RECOMENDADO: todo desde tu laptop

El más confiable. No depende de internet ni de la PC del aula. Conecta tu laptop al proyector.

1. **Levanta HAMPIQ** (abre PowerShell en la carpeta del repo):
   ```powershell
   .\Casos_de_uso\expo\1-iniciar-hampiq.ps1
   ```
   Se abren dos ventanas (BACKEND y FRONTEND) y verás **“LISTO”**. La app queda en `http://localhost:5173`.

2. **Muestra la app** (opcional, 1 min): abre `http://localhost:5173`, inicia sesión con el paciente demo `45872136 / hampiq123` y enseña “Compartir acceso”.

3. **Corre los tests EN VIVO** (Chrome visible):
   ```powershell
   .\Casos_de_uso\expo\2-correr-tests-demo.ps1
   ```
   Se abre Chrome solo y ejecuta las **6 pruebas CC-01…CC-06** (~40 s). Al final: **“Superado: 6”**.

   - Ver la **suite completa** (27 pruebas): `... \2-correr-tests-demo.ps1 -Full`
   - Alternativa con más “show”: abre **`Casos_de_uso\HampiqUiTests.sln`** en Visual Studio → *Prueba → Explorador de pruebas* → filtra por `ControlCalidad` → *Ejecutar*. Se ven los checks verdes uno a uno.

4. **Al terminar:**
   ```powershell
   .\Casos_de_uso\expo\3-detener-hampiq.ps1
   ```

---

## 3. Plan B — Presentas en una PC del aula (no es tu laptop)

La PC del aula probablemente **no tiene .NET/Node/Python**, así que **no corras los tests ahí**. Haz esto:

1. En **tu laptop**, levanta HAMPIQ **con link público**:
   ```powershell
   .\Casos_de_uso\expo\1-iniciar-hampiq.ps1 -Tunnel
   ```
   En la ventana **“TUNEL PUBLICO”** aparece una URL tipo `https://algo-al-azar.trycloudflare.com`. **Cópiala.**

2. En la **PC del aula**, abre esa URL en el navegador → **la app HAMPIQ funciona en vivo** (login, token, emergencia, auditoría). Esto ya demuestra el producto “solo con el link”.

3. Para los **tests de Selenium**, elige una:
   - **(preferido)** Muéstralos desde **tu laptop** (proyecta tu laptop un momento) con `2-correr-tests-demo.ps1`.
   - **(si solo hay la PC del aula)** Usa el **respaldo grabado** (sección 5) o el **deck de evidencia** (link) para explicar las pruebas y sus resultados.
   - **(avanzado)** Si la PC del aula tiene o le puedes instalar .NET 9 + Chrome, copia la carpeta `Casos_de_uso` por USB y corre:
     ```powershell
     .\expo\2-correr-tests-demo.ps1 -BaseUrl https://TU-URL.trycloudflare.com
     ```
     Así los tests (en la PC del aula) apuntan a la app que corre en tu laptop vía el túnel.

> **Importante:** el túnel expone *tu app*; que la PC del aula corra *los tests* aún necesita .NET+Chrome ahí. Si no lo hay, no fuerces el demo en vivo: usa el respaldo.

---

## 4. Qué decir en cada prueba (guion de 6)

| # | Prueba | En una frase para el público |
|---|--------|------------------------------|
| **CC-01** | Login del paciente | “Verifica el ingreso con DNI y contraseña reales contra el backend; llega a su panel.” |
| **CC-02** | Token temporal | “La función estrella: genera un token `HMPQ-XXXX-XXXX` con duración y usos limitados.” |
| **CC-03** | Emergencia | “Sin login, solo se ven los **datos vitales**; nunca el historial completo.” |
| **CC-04** | Sesión segura | “Seguridad: el token de sesión **no** es robable por JavaScript (cookie HttpOnly).” |
| **CC-05** | Cierre de sesión | “Seguridad: al cerrar sesión, el servidor **invalida** la sesión (401), no solo el navegador.” |
| **CC-06** | Acceso admin | “Seguridad: el acceso rápido **no** entra como administrador sin credenciales.” |

Cierre sugerido: *“3 pruebas confirman que las funciones clave operan bien y 3 confirman que las vulnerabilidades que encontramos ya están cerradas. Total: 6/6 en verde, y la suite completa de regresión, 27/27.”*

---

## 5. Respaldo por si falla el internet o el equipo

Ten a mano, sin depender de nada en vivo:
- **Capturas de evidencia:** `Casos_de_uso\Evidencias\CC-01…CC-06-*.png` (una por prueba).
- **Deck de evidencia (link):** una página web con las 6 pruebas y sus capturas que abres desde cualquier navegador (te lo paso aparte).
- **Documentos:** `PLAN_DE_CONTROL_DE_CALIDAD_Grupo5.docx` (con capturas embebidas) y el `.docx` de la plantilla IC.

**Graba un video de 1 min (muy recomendable) la noche anterior:**
1. Pulsa **`Win + G`** (Xbox Game Bar) → botón de grabar (o `Win + Alt + R`).
2. Corre `2-correr-tests-demo.ps1` y deja que terminen las 6 pruebas.
3. Detén la grabación. El video queda en `Vídeos\Capturas`. Llévalo en el USB.

---

## 6. Solución de problemas rápida

| Síntoma | Qué hacer |
|--------|-----------|
| “Superado: 5” y falla **CC-03** | El backend no tiene el modo emergencia. Reinicia con `1-iniciar-hampiq.ps1` (ya pone `HAMPIQ_DEMO_EMERGENCY=1`). |
| Muchos fallos raros / 429 | Reinicia con el script (pone `HAMPIQ_DISABLE_RATELIMIT=1`). |
| “no respondió http://localhost:5173” | La ventana FRONTEND no terminó de cargar; espera 10 s y reintenta el runner. |
| El link del túnel no abre | Revisa la ventana “TUNEL PUBLICO”; si expiró, vuelve a lanzar con `-Tunnel` (la URL cambia). |
| Chrome no abre | Verifica que Chrome esté instalado; o cambia a Edge en `HampiqUiTests\appsettings.json` (`"Browser": "edge"`). |
| Se quedó algo colgado | `3-detener-hampiq.ps1` y vuelve a empezar. |

---

## 7. Orden de comandos (chuleta)

```powershell
# 1) Levantar todo (con link para el aula: agrega -Tunnel)
.\Casos_de_uso\expo\1-iniciar-hampiq.ps1            # o  ... -Tunnel

# 2) Correr el demo de los tests (Chrome visible)
.\Casos_de_uso\expo\2-correr-tests-demo.ps1         # 6 pruebas
.\Casos_de_uso\expo\2-correr-tests-demo.ps1 -Full   # 27 pruebas

# 3) Al terminar
.\Casos_de_uso\expo\3-detener-hampiq.ps1
```

> Si PowerShell bloquea el script (“no se puede cargar … está deshabilitada”), ábrelo así una vez:
> `powershell -ExecutionPolicy Bypass -File .\Casos_de_uso\expo\1-iniciar-hampiq.ps1`
