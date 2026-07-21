# ============================================================================
#  HAMPIQ · Ejecutar los tests de Selenium para la exposición (Grupo 5)
#
#  Por defecto corre la BATERÍA CURADA de 6 pruebas (CC-01…CC-06) con Chrome
#  VISIBLE (no headless), que es lo ideal para el demo en vivo (~40 s).
#
#  Uso:
#     .\Casos_de_uso\expo\2-correr-tests-demo.ps1                 # 6 pruebas, Chrome visible
#     .\Casos_de_uso\expo\2-correr-tests-demo.ps1 -Full          # las 27 pruebas (regresión completa)
#     .\Casos_de_uso\expo\2-correr-tests-demo.ps1 -Headless      # sin ventana (para regenerar evidencia)
#     .\Casos_de_uso\expo\2-correr-tests-demo.ps1 -BaseUrl https:// XXXX.trycloudflare.com
#                                                                 # apuntar a un frontend remoto (túnel)
#
#  REQUISITOS en esta máquina: .NET SDK 9 + Google Chrome + backend/frontend en marcha
#  (usa antes 1-iniciar-hampiq.ps1). El driver de Chrome se descarga solo (Selenium Manager).
# ============================================================================
param(
    [switch]$Full,
    [switch]$Headless,
    [string]$BaseUrl
)

$ErrorActionPreference = "Stop"
$RepoRoot   = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$CasosDeUso = Join-Path $RepoRoot "Casos_de_uso"
$Evidencias = Join-Path $CasosDeUso "Evidencias"

Set-Location $CasosDeUso

# Captura de evidencia (PNG) durante la corrida
$env:HAMPIQ_EVIDENCE_DIR = $Evidencias

# Chrome visible por defecto (mejor para el público). -Headless lo oculta.
if ($Headless) { $env:HAMPIQ_HEADLESS = "1" } else { Remove-Item Env:\HAMPIQ_HEADLESS -ErrorAction SilentlyContinue }

# Apuntar a un frontend remoto (p. ej. el túnel) si se indica -BaseUrl
if ($BaseUrl) {
    $env:HAMPIQ_BASE_URL = $BaseUrl.Trim()
    Write-Host "Apuntando los tests a: $($env:HAMPIQ_BASE_URL)" -ForegroundColor Yellow
} else {
    Remove-Item Env:\HAMPIQ_BASE_URL -ErrorAction SilentlyContinue
}

# Comprobar que el frontend responde antes de correr (evita fallos por servicios caídos)
$target = if ($BaseUrl) { $env:HAMPIQ_BASE_URL } else { "http://localhost:5173" }
try {
    $code = (Invoke-WebRequest -UseBasicParsing -Uri $target -TimeoutSec 4).StatusCode
    Write-Host "Frontend OK ($code) en $target" -ForegroundColor Green
} catch {
    Write-Host "AVISO: no respondio $target. ¿Levantaste 1-iniciar-hampiq.ps1?" -ForegroundColor Yellow
}

if ($Full) {
    Write-Host "Ejecutando la SUITE COMPLETA (27 pruebas)..." -ForegroundColor Cyan
    dotnet test HampiqUiTests/HampiqUiTests.csproj --nologo -v minimal
} else {
    Write-Host "Ejecutando la BATERIA CURADA (CC-01..CC-06)..." -ForegroundColor Cyan
    dotnet test HampiqUiTests/HampiqUiTests.csproj --filter "TestCategory=ControlCalidad" --nologo -v minimal
}

Write-Host ""
Write-Host "Evidencia (capturas) en: $Evidencias" -ForegroundColor Green
