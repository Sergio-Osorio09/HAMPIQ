# ============================================================================
#  HAMPIQ · Arranque para la exposición (Grupo 5)
#  Levanta backend (:8000) + frontend (:5173) y, opcionalmente, un túnel público.
#
#  Uso (desde PowerShell, en la carpeta del repo o donde sea):
#     .\Casos_de_uso\expo\1-iniciar-hampiq.ps1              # solo local
#     .\Casos_de_uso\expo\1-iniciar-hampiq.ps1 -Tunnel      # + link público (Cloudflare)
#
#  Abre una ventana por servicio (backend, frontend y —si -Tunnel— el túnel) para
#  que veas los logs y el LINK público. Para detener todo: cierra esas ventanas
#  (o ejecuta 3-detener-hampiq.ps1).
# ============================================================================
param(
    [switch]$Tunnel
)

$ErrorActionPreference = "Stop"

# Raíz del repo = dos niveles arriba de este script (Casos_de_uso\expo\ -> repo)
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$Backend  = Join-Path $RepoRoot "backend"
$Frontend = Join-Path $RepoRoot "frontend"
$Python   = Join-Path $Backend  ".venv\Scripts\python.exe"

Write-Host "==================================================================" -ForegroundColor Cyan
Write-Host " HAMPIQ · arranque para la exposicion (Grupo 5)" -ForegroundColor Cyan
Write-Host "==================================================================" -ForegroundColor Cyan
Write-Host " Repo:     $RepoRoot"
Write-Host " Backend:  http://127.0.0.1:8000   (FastAPI + Uvicorn)"
Write-Host " Frontend: http://localhost:5173    (Vite / React)"
if ($Tunnel) { Write-Host " Tunel:    Cloudflare (el LINK aparece en su ventana)" -ForegroundColor Yellow }
Write-Host ""

# --- Comprobaciones rapidas ---
if (-not (Test-Path $Python))   { Write-Host "ERROR: no existe el venv del backend ($Python). Crea el entorno primero (ver README)." -ForegroundColor Red; exit 1 }
if (-not (Test-Path (Join-Path $Frontend "node_modules"))) { Write-Host "AVISO: falta node_modules; ejecutando 'npm install' una vez..." -ForegroundColor Yellow; Push-Location $Frontend; npm install; Pop-Location }

# --- 1) BACKEND (ventana propia) ---
# HAMPIQ_DEMO_EMERGENCY=1  -> habilita 'Simular escaneo de QR' (prueba CC-03)
# HAMPIQ_DISABLE_RATELIMIT=1 -> evita 429 al salir todas las peticiones de la misma IP
$backendCmd = @"
`$host.UI.RawUI.WindowTitle = 'HAMPIQ · BACKEND (:8000)'
Set-Location '$Backend'
`$env:HAMPIQ_DEMO_EMERGENCY = '1'
`$env:HAMPIQ_DISABLE_RATELIMIT = '1'
Write-Host '>> Iniciando backend en http://127.0.0.1:8000 ...' -ForegroundColor Green
& '$Python' -m uvicorn app.main:app --port 8000 --host 127.0.0.1
"@
Start-Process powershell -ArgumentList "-NoExit","-Command",$backendCmd | Out-Null
Write-Host "[1/3] Backend lanzado en su ventana." -ForegroundColor Green

# --- 2) FRONTEND (ventana propia) ---
$frontendCmd = @"
`$host.UI.RawUI.WindowTitle = 'HAMPIQ · FRONTEND (:5173)'
Set-Location '$Frontend'
Write-Host '>> Iniciando frontend en http://localhost:5173 ...' -ForegroundColor Green
npm run dev
"@
Start-Process powershell -ArgumentList "-NoExit","-Command",$frontendCmd | Out-Null
Write-Host "[2/3] Frontend lanzado en su ventana." -ForegroundColor Green

# --- 3) TUNEL PUBLICO (opcional) ---
if ($Tunnel) {
    $tunnelCmd = @"
`$host.UI.RawUI.WindowTitle = 'HAMPIQ · TUNEL PUBLICO (Cloudflare)'
Write-Host '>> Creando link publico con Cloudflare...' -ForegroundColor Green
Write-Host '>> Copia la URL https://XXXX.trycloudflare.com que aparece abajo.' -ForegroundColor Yellow
cloudflared tunnel --url http://localhost:5173
"@
    Start-Process powershell -ArgumentList "-NoExit","-Command",$tunnelCmd | Out-Null
    Write-Host "[3/3] Tunel lanzado. El LINK publico aparece en la ventana 'TUNEL PUBLICO'." -ForegroundColor Yellow
} else {
    Write-Host "[3/3] Sin tunel (usa -Tunnel para un link publico)." -ForegroundColor DarkGray
}

# --- Espera activa hasta que respondan ---
Write-Host ""
Write-Host "Esperando a que los servicios respondan..." -ForegroundColor Cyan
$ok = $false
for ($i = 1; $i -le 40; $i++) {
    try {
        $be = (Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:8000/api/health" -TimeoutSec 2).StatusCode
    } catch { $be = 0 }
    try {
        $fe = (Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:5173" -TimeoutSec 2).StatusCode
    } catch { $fe = 0 }
    if ($be -eq 200 -and $fe -eq 200) { $ok = $true; break }
    Start-Sleep -Seconds 1
}
Write-Host ""
if ($ok) {
    Write-Host "==================================================================" -ForegroundColor Green
    Write-Host " LISTO. HAMPIQ esta corriendo:" -ForegroundColor Green
    Write-Host "   Local:  http://localhost:5173" -ForegroundColor Green
    if ($Tunnel) { Write-Host "   Link publico: ver la ventana 'TUNEL PUBLICO' (https://...trycloudflare.com)" -ForegroundColor Yellow }
    Write-Host "==================================================================" -ForegroundColor Green
    Write-Host " Para el demo de Selenium, ahora corre:" -ForegroundColor Cyan
    Write-Host "   .\Casos_de_uso\expo\2-correr-tests-demo.ps1" -ForegroundColor White
} else {
    Write-Host "AVISO: los servicios aun no responden. Revisa las ventanas BACKEND/FRONTEND por si hubo error." -ForegroundColor Yellow
}
