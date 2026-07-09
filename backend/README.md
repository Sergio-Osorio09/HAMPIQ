# Hampiq — Backend (FastAPI)

API REST de Hampiq. Implementa los casos de uso del DAS (auth, tokens médicos con TTL,
historial clínico, auditoría inmutable, modo emergencia, medicinas) con FastAPI +
SQLAlchemy + JWT/RBAC, más el hardening del avance: **sesión en cookie HttpOnly + CSRF**,
**logout real** (denylist de JWT), **MFA por TOTP**, **multi-paciente** y **rate-limit**.

Cumple el roadmap del DAS: por defecto usa **PostgreSQL** y **Redis** (Memurai en Windows)
para el TTL de tokens y el rate-limit. Ambos con **degradación segura**: si Postgres no
está provisionado, cae a **SQLite** (`hampiq.db`); si Redis no responde, usa la BD / memoria.
La capa de acceso (SQLAlchemy) y los routers no cambian según el motor.

## Requisitos
- Python 3.11+ (probado con 3.12)
- (Opcional, recomendado) **PostgreSQL 17** — `winget install PostgreSQL.PostgreSQL.17`
- (Opcional, recomendado) **Memurai** (Redis para Windows) — `winget install Memurai.MemuraiDeveloper --scope machine`

> Sin Postgres/Redis el backend igual arranca: usa SQLite y rate-limit en memoria.

## Cómo ejecutar (Windows / PowerShell)

**Primera vez (instalar dependencias):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

**Arrancar el servidor (recomendado, estable):**
```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8000
```

- API: http://127.0.0.1:8000/api
- Documentación interactiva (OpenAPI/Swagger): http://127.0.0.1:8000/docs
- Al primer arranque se crea el esquema y se siembran los datos automáticamente.
  Para reiniciar los datos: en SQLite borra `hampiq.db`; en Postgres, `DROP/CREATE` la base.

## Base de datos y caché (PostgreSQL + Redis)

**PostgreSQL** (por defecto). Provisiona la base y el rol una sola vez:
```powershell
powershell -ExecutionPolicy Bypass -File backend\scripts\setup_postgres.ps1
# crea el rol hampiq y la base hampiq (te pedirá la contraseña del superusuario postgres)
```
Cadena por defecto: `postgresql+psycopg://hampiq:hampiq@localhost:5432/hampiq`
(sobreescribible con `HAMPIQ_DATABASE_URL`). **Si Postgres no está disponible, el backend
cae a SQLite automáticamente** (verás un aviso en la consola) — no necesitas hacer nada.

Para **forzar SQLite** en local: `set HAMPIQ_DATABASE_URL=sqlite:///./hampiq.db`.

**Redis / Memurai** (TTL de tokens + rate-limit compartido). Se usa si responde en
`redis://localhost:6379/0` (`HAMPIQ_REDIS_URL`). Verifica: `& "C:\Program Files\Memurai\memurai-cli.exe" ping` → `PONG`.
Si no está, el backend degrada a la columna `expires_at` (TTL) y a un rate-limit en memoria.
Desactivable con `HAMPIQ_DISABLE_REDIS=1`.

## Variables de entorno útiles
| Variable | Efecto |
| -------- | ------ |
| `HAMPIQ_DATABASE_URL` | Cadena de BD (default Postgres; acepta `sqlite:///./hampiq.db`) |
| `HAMPIQ_REDIS_URL` | URL de Redis/Memurai (default `redis://localhost:6379/0`) |
| `HAMPIQ_DISABLE_REDIS` | `1` para no usar Redis (fallback BD/memoria) |
| `HAMPIQ_DISABLE_RATELIMIT` | `1` para desactivar el rate-limit (lo usan las pruebas) |
| `HAMPIQ_DEMO_EMERGENCY` | `1` expone `GET /emergency/demo-code` (botón «Simular escaneo de QR») |
| `HAMPIQ_JWT_SECRET` | Secreto JWT (si no, se genera y persiste en `.jwt_secret`) |
| `HAMPIQ_COOKIE_SECURE` | `1` marca las cookies como `Secure` (al servir por HTTPS) |

> ⚠️ **No uses `--reload` en Windows aquí.** El watcher vigila toda la carpeta `backend/` y,
> al crearse `hampiq.db` durante el arranque (el seed), tumba el proceso (el server se apaga
> apenas inicia). Si necesitas auto-recarga mientras editas el código del backend, limita el
> watch a la carpeta `app/`:
> ```powershell
> .\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8000 --reload --reload-dir app
> ```

## Cómo apagarlo / suspenderlo

- En la terminal donde corre: **`Ctrl + C`** (apagado limpio). Para volver a levantarlo, repite el
  comando de arranque.
- Si el puerto quedó ocupado por un proceso anterior (p. ej. error `WinError 10013` al reiniciar),
  libéralo:
  ```powershell
  Get-NetTCPConnection -LocalPort 8000 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
  ```
- O usa otro puerto: `--port 8001`. Si cambias el puerto, ajusta también el frontend con
  `VITE_API_URL` (p. ej. `http://127.0.0.1:8001/api`) y, si hace falta, `CORS_ORIGINS` en `app/config.py`.

## Credenciales de demostración
| Rol      | DNI        | Contraseña  |
| -------- | ---------- | ----------- |
| Paciente | `45872136` | `hampiq123` |
| Médico   | `40221785` | `medico123` |
| Admin    | `10000001` | `admin123`  |

## Endpoints principales (prefijo `/api`)
- **Auth:** `GET /reniec/{dni}` · `POST /auth/register` · `POST /auth/login` · `POST /auth/login/mfa` · `POST /auth/logout` · `GET /me`
- **Cuenta / MFA:** `POST /account/password` · `POST /mfa/enroll` · `POST /mfa/confirm` · `POST /mfa/disable`
- **Tokens (paciente):** `GET /tokens` · `POST /tokens` · `POST /tokens/{code}/revoke`
- **Acceso médico:** `POST /access/validate` (devuelve el paciente del token → multi-paciente)
- **Historial:** `GET /history` · `POST /history` (médico)
- **Recetas / Estudios:** `GET|POST /recetas` · `GET|POST /studies`
- **Auditoría / Sesiones:** `GET /audit` · `GET /sessions` · `DELETE /sessions/{id}`
- **Emergencia (público):** `POST /emergency/validate` · `GET /emergency/demo-code` (solo demo, requiere `HAMPIQ_DEMO_EMERGENCY=1`)
- **Vitales / Medicinas:** `GET /vitals` · `GET /medicines`
- **Admin:** `GET /admin/users` · `GET /admin/tokens` · `GET /admin/audit`

> **Sesión:** el login/registro fija una cookie **HttpOnly** (`hampiq_session`, el JWT) y una
> cookie CSRF legible (`hampiq_csrf`). Las peticiones de escritura por cookie exigen el header
> `X-CSRF-Token` (double-submit). Los clientes de API/pruebas pueden seguir usando `Authorization: Bearer`
> (sin CSRF). El logout mete el `jti` del token en una denylist → el token deja de valer aunque no haya expirado.

## Estructura (DAS §7.3)
```
app/
  main.py          # FastAPI, CORS, cabeceras de seguridad, arranque + seed
  config.py        # configuración (JWT, DB Postgres, Redis, cookies, flags)
  database.py      # engine/session SQLAlchemy + fallback a SQLite si Postgres no responde
  redis_client.py  # cliente Redis opcional (TTL de tokens + rate-limit) con degradación
  models.py        # entidades ORM (Vista de Datos) + TokenDenylist, MFA, perfil
  schemas.py       # validación de entrada (Pydantic)
  security.py      # hash (PBKDF2) + JWT con jti + token CSRF
  cookies.py       # emisión/limpieza de las cookies de sesión (HttpOnly) y CSRF
  mfa.py           # TOTP (pyotp) + reto efímero del login en dos pasos
  deps.py          # auth por cookie o Bearer + CSRF + denylist de jti + RBAC
  serializers.py   # ORM → JSON (timestamps en ms para el frontend)
  ratelimit.py     # rate-limit por IP (Redis con fallback en memoria)
  data.py          # datos sembrados (mock) — incluye pacientes adicionales
  seed.py          # carga inicial de la BD
  scripts/setup_postgres.ps1  # provisiona rol/base de Postgres
  routers/         # auth, account, mfa, catalog, tokens, clinical, audit, emergency, admin
```

## Reglas de negocio preservadas (DAS) y hardening del avance
- Token: se valida TTL **y** usos en cada consulta; descuento de usos; revocación inmediata.
  TTL además cacheado en Redis (BD = fuente de verdad).
- Auditoría: **append-only** (nunca se edita ni borra); registra cada operación.
- Emergencia: expone **solo** el subconjunto vital del dueño del código, nunca el historial.
- Eventos clínicos: **sin borrado físico** (`deleted_at` para archivado lógico).
- Contraseñas: hash **PBKDF2** (600k), nunca en texto plano; cambio de contraseña autogestionado.
- **Sesión en cookie HttpOnly** (no robable por XSS) + **CSRF double-submit**.
- **Logout real**: denylist de `jti` (el JWT deja de valer al cerrar sesión).
- **MFA por TOTP** (app autenticadora) opcional por cuenta; login en dos pasos.
- **Multi-paciente**: el médico ve/escribe el historial del paciente cuyo token validó
  (concesión por paciente); registro anti-enumeración; rate-limit en endpoints sensibles.
