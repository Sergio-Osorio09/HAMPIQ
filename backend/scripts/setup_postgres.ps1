<#
  Provisiona la base de datos local de HAMPIQ en PostgreSQL (idempotente).

  Crea el rol `hampiq` (contraseña `hampiq`) y la base `hampiq`, que es lo que
  espera la cadena por defecto:
      postgresql+psycopg://hampiq:hampiq@localhost:5432/hampiq

  Requisitos: PostgreSQL instalado (winget install PostgreSQL.PostgreSQL.17) y el
  servicio corriendo. Ejecuta con el superusuario `postgres`; te pedirá su clave
  (la que definiste al instalar).

  Uso:
      powershell -ExecutionPolicy Bypass -File backend\scripts\setup_postgres.ps1
      # opcional: -Psql "C:\Program Files\PostgreSQL\17\bin\psql.exe"
#>
param(
  [string]$Psql = "",
  [string]$SuperUser = "postgres",
  [string]$Db = "hampiq",
  [string]$Role = "hampiq",
  [string]$RolePassword = "hampiq"
)

$ErrorActionPreference = "Stop"

if (-not $Psql) {
  $candidate = Get-ChildItem "C:\Program Files\PostgreSQL\*\bin\psql.exe" -ErrorAction SilentlyContinue |
               Sort-Object FullName -Descending | Select-Object -First 1
  if ($candidate) { $Psql = $candidate.FullName }
  else { $c = Get-Command psql -ErrorAction SilentlyContinue; if ($c) { $Psql = $c.Source } }
}
if (-not $Psql -or -not (Test-Path $Psql)) {
  Write-Error "No se encontró psql.exe. Instala PostgreSQL o pásalo con -Psql."
  exit 1
}

Write-Host "Usando psql: $Psql"
Write-Host "Se te pedirá la contraseña del superusuario '$SuperUser'." -ForegroundColor Yellow

# Crear rol si no existe.
$createRole = @"
DO `$`$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '$Role') THEN
    CREATE ROLE $Role LOGIN PASSWORD '$RolePassword';
  END IF;
END `$`$;
"@
& $Psql -U $SuperUser -h localhost -d postgres -v ON_ERROR_STOP=1 -c $createRole

# Crear base si no existe (CREATE DATABASE no admite IF NOT EXISTS: se comprueba antes).
$dbExists = & $Psql -U $SuperUser -h localhost -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$Db'"
if ($dbExists -ne "1") {
  & $Psql -U $SuperUser -h localhost -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE $Db OWNER $Role;"
  Write-Host "Base '$Db' creada." -ForegroundColor Green
} else {
  Write-Host "Base '$Db' ya existía." -ForegroundColor Green
}

Write-Host "Listo. Cadena de conexión:" -ForegroundColor Green
Write-Host "  postgresql+psycopg://$Role`:$RolePassword@localhost:5432/$Db"
