# ============================================================================
#  HAMPIQ - Setup de UNA SOLA VEZ para la laptop de la exposicion
#  Deja la laptop lista para correr TODO el proyecto (backend + frontend) y los
#  tests de Selenium. Ejecutalo una vez (con internet); luego usa 1-iniciar-hampiq.ps1.
#
#  Uso:
#     .\Casos_de_uso\expo\0-setup-laptop.ps1
#     .\Casos_de_uso\expo\0-setup-laptop.ps1 -Build     # ademas compila el frontend
#
#  Si PowerShell bloquea el script:
#     powershell -ExecutionPolicy Bypass -File .\Casos_de_uso\expo\0-setup-laptop.ps1
# ============================================================================
param([switch]$Build)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$Backend  = Join-Path $RepoRoot "backend"
$Frontend = Join-Path $RepoRoot "frontend"
$Casos    = Join-Path $RepoRoot "Casos_de_uso"

function Have($name) { return $null -ne (Get-Command $name -ErrorAction SilentlyContinue) }

Write-Host "==================================================================" -ForegroundColor Cyan
Write-Host " HAMPIQ - setup de la laptop (una sola vez)" -ForegroundColor Cyan
Write-Host "==================================================================" -ForegroundColor Cyan
Write-Host " Repo: $RepoRoot`n"

# ---------------- 1) Verificar prerequisitos ----------------
Write-Host "[1/4] Verificando herramientas..." -ForegroundColor Cyan
$faltan = @()

# .NET SDK (viene con Visual Studio; hace falta el 9)
if (Have "dotnet") {
    $dn = (dotnet --version)
    Write-Host "  .NET SDK: $dn" -ForegroundColor Green
    if ($dn -notmatch "^9\.") { Write-Host "    (aviso: se probo con .NET 9; el $dn podria servir igual)" -ForegroundColor Yellow }
} else {
    $faltan += "- .NET SDK 9  ->  https://dotnet.microsoft.com/download/dotnet/9.0  (o instala 'Desarrollo de escritorio de .NET' en Visual Studio)"
}

# Python 3 (backend). Preferimos el lanzador 'py'.
$UsePy = Have "py"
$pyOk = $false
if ($UsePy) { try { if ((py -3 --version 2>&1) -match "Python 3") { $pyOk = $true } } catch {} }
elseif (Have "python") { try { if ((python --version 2>&1) -match "Python 3") { $pyOk = $true; $UsePy = $false } } catch {} }
if ($pyOk) {
    $pv = if ($UsePy) { py -3 --version } else { python --version }
    Write-Host "  $pv" -ForegroundColor Green
} else {
    $faltan += "- Python 3.11+  ->  https://www.python.org/downloads/  (marca 'Add python.exe to PATH' al instalar)"
}

# Node.js (frontend)
if (Have "node") {
    Write-Host "  Node.js: $(node --version)" -ForegroundColor Green
} else {
    $faltan += "- Node.js 20+  ->  https://nodejs.org/  (version LTS)"
}

# Google Chrome (Selenium)
$chromePaths = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LocalAppData\Google\Chrome\Application\chrome.exe"
)
if ($chromePaths | Where-Object { Test-Path $_ }) {
    Write-Host "  Google Chrome: OK" -ForegroundColor Green
} else {
    $faltan += "- Google Chrome  ->  https://www.google.com/chrome/  (o cambia a Edge en HampiqUiTests\appsettings.json)"
}

if ($faltan.Count -gt 0) {
    Write-Host "`nFALTAN herramientas. Instalalas y vuelve a correr este script:" -ForegroundColor Red
    $faltan | ForEach-Object { Write-Host "   $_" -ForegroundColor Yellow }
    Write-Host "`n(Tras instalar, cierra y reabre PowerShell para que tome el PATH.)" -ForegroundColor Yellow
    exit 1
}
Write-Host "  Todo presente." -ForegroundColor Green

# ---------------- 2) Backend: venv + dependencias ----------------
Write-Host "`n[2/4] Backend: entorno virtual y dependencias..." -ForegroundColor Cyan
Set-Location $Backend
if (-not (Test-Path ".venv\Scripts\python.exe")) {
    Write-Host "  Creando .venv..."
    if ($UsePy) { py -3 -m venv .venv } else { python -m venv .venv }
} else {
    Write-Host "  .venv ya existe."
}
& ".\.venv\Scripts\python.exe" -m pip install --upgrade pip --quiet
Write-Host "  Instalando requirements.txt (puede tardar)..."
& ".\.venv\Scripts\python.exe" -m pip install -r requirements.txt --quiet
Write-Host "  Backend listo." -ForegroundColor Green

# ---------------- 3) Frontend: dependencias ----------------
Write-Host "`n[3/4] Frontend: npm install..." -ForegroundColor Cyan
Set-Location $Frontend
npm install
if ($Build) { Write-Host "  Compilando frontend (build)..."; npm run build }
Write-Host "  Frontend listo." -ForegroundColor Green

# ---------------- 4) Tests: restaurar/compilar ----------------
Write-Host "`n[4/4] Tests Selenium: compilando el proyecto .NET..." -ForegroundColor Cyan
Set-Location $Casos
dotnet build HampiqUiTests\HampiqUiTests.csproj --nologo -v quiet
Write-Host "  Tests listos." -ForegroundColor Green

# ---------------- Fin ----------------
Write-Host "`n==================================================================" -ForegroundColor Green
Write-Host " SETUP COMPLETO. El dia de la expo, en ESTA laptop:" -ForegroundColor Green
Write-Host "==================================================================" -ForegroundColor Green
Write-Host "   1) Levantar la app:   .\Casos_de_uso\expo\1-iniciar-hampiq.ps1" -ForegroundColor White
Write-Host "   2) Correr los tests:  .\Casos_de_uso\expo\2-correr-tests-demo.ps1" -ForegroundColor White
Write-Host "   3) Al terminar:       .\Casos_de_uso\expo\3-detener-hampiq.ps1" -ForegroundColor White
Write-Host "`n (Todo local, sin internet ni links: es lo mas confiable para la demo en vivo.)" -ForegroundColor Cyan
