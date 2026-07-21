# Setup de la laptop de la universidad — correr HAMPIQ + tests en vivo

> Objetivo: dejar la laptop de la expo lista para correr **todo el proyecto** (app + tests) **en local**, sin depender de internet ni de links. Es la forma más confiable para la demo en vivo.

---

## Por qué en local (y no por un link)

Probamos servir la app desde otra PC y correr los tests por un túnel público: **el túnel gratuito no es fiable para Selenium** (las esperas se agotan aunque la app cargue). En cambio, **todo en la misma laptop = 6/6 en ~35 s, siempre**. Por eso la app y los tests van en la **misma laptop**.

---

## 1. Qué necesita la laptop (instalar una vez, con internet)

| Herramienta | Para qué | Descarga |
|-------------|----------|----------|
| **Visual Studio Community** | Correr/ver los tests | ya lo tienes |
| **.NET SDK 9** | Ejecutar los tests | viene con VS (carga ".NET desktop") o https://dotnet.microsoft.com/download/dotnet/9.0 |
| **Python 3.11+** | Backend (FastAPI) | https://www.python.org/downloads/ — marca **"Add python.exe to PATH"** |
| **Node.js 20+ (LTS)** | Frontend (Vite/React) | https://nodejs.org/ |
| **Google Chrome** | Navegador de Selenium | https://www.google.com/chrome/ |
| **Git** (opcional) | Clonar el repo | https://git-scm.com/ (o copia la carpeta por USB) |

> Sin permisos de administrador igual puedes: Python y Node ofrecen instalación "solo para este usuario".

---

## 2. Traer el proyecto a la laptop

- **Con Git:** `git clone https://github.com/Sergio-Osorio09/HAMPIQ.git`, y cambia a la rama del avance:
  ```powershell
  cd HAMPIQ
  git checkout feat/mobile-responsive-ui
  ```
- **Sin Git (USB):** copia toda la carpeta `HAMPIQ`. *No* copies `backend\.venv` ni `frontend\node_modules` (se regeneran en el paso 3 y pesan mucho).

---

## 3. Preparar todo con UN comando

Abre **PowerShell** en la carpeta del repo y corre:

```powershell
.\Casos_de_uso\expo\0-setup-laptop.ps1
```

El script:
1. Verifica que estén .NET, Python, Node y Chrome (si falta algo, te dice cuál y el link).
2. Crea el entorno del **backend** (`.venv`) e instala sus dependencias.
3. Instala las dependencias del **frontend** (`npm install`).
4. Compila el proyecto de **tests**.

> Si PowerShell bloquea el script ("la ejecución de scripts está deshabilitada"):
> ```powershell
> powershell -ExecutionPolicy Bypass -File .\Casos_de_uso\expo\0-setup-laptop.ps1
> ```

Tarda unos minutos (descarga dependencias). Al terminar dice **"SETUP COMPLETO"**.

---

## 4. El día de la expo (3 comandos)

```powershell
# 1) Levantar la app (backend + frontend)
.\Casos_de_uso\expo\1-iniciar-hampiq.ps1

# 2) Correr los tests EN VIVO (Chrome se abre solo y ejecuta las 6 pruebas)
.\Casos_de_uso\expo\2-correr-tests-demo.ps1

# 3) Al terminar
.\Casos_de_uso\expo\3-detener-hampiq.ps1
```

- Ver las **27** pruebas (regresión completa): `2-correr-tests-demo.ps1 -Full`
- Alternativa con más "show": abre `Casos_de_uso\HampiqUiTests.sln` en Visual Studio → *Prueba → Explorador de pruebas* → filtra por `ControlCalidad` → *Ejecutar*.

El guion de qué decir en cada prueba está en **[GUIA_EXPOSICION.md](GUIA_EXPOSICION.md)**.

---

## 5. Ensayo (hazlo ANTES, no en el aula)

Corre los 3 comandos del paso 4 una vez, de principio a fin, en la laptop. Debes ver **"Superado: 6"**. Si funciona en el ensayo, funcionará en la expo (no depende de la red).

---

## 6. Problemas comunes

| Síntoma | Solución |
|--------|----------|
| "python no se reconoce" | Reinstala Python marcando "Add to PATH", cierra y reabre PowerShell. |
| "npm no se reconoce" | Instala Node.js (LTS), cierra y reabre PowerShell. |
| Falla **CC-03** (emergencia) | Usa siempre `1-iniciar-hampiq.ps1` (activa `HAMPIQ_DEMO_EMERGENCY=1`). |
| Muchos fallos raros | Reinicia con el script (activa `HAMPIQ_DISABLE_RATELIMIT=1`). |
| Chrome no abre | Verifica Chrome, o cambia a Edge en `HampiqUiTests\appsettings.json` (`"Browser": "edge"`). |
| Algo quedó colgado | `.\Casos_de_uso\expo\3-detener-hampiq.ps1` y reintenta. |

---

## 7. Red de seguridad (recomendado)

Aunque todo sea local, para una demo en vivo conviene tener respaldo:
- **Video** de las 6 pruebas en verde (grábalo en el ensayo: `Win + G` → grabar).
- **Deck de evidencia** offline: `Casos_de_uso\expo\evidencia-tests-selenium.html` (ábrelo con doble clic desde un USB, sin internet).
- Documentos: `PLAN_DE_CONTROL_DE_CALIDAD_Grupo5.docx` y la plantilla IC rellenada.

> Si además quieres MOSTRAR la app por un link (no para los tests), en `GUIA_EXPOSICION.md` §0.5 están los comandos del túnel de Cloudflare.
