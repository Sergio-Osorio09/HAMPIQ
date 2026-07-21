# ============================================================================
#  HAMPIQ · Detener los servicios de la exposición
#  Cierra lo que escuche en :8000 (backend) y :5173 (frontend) y cualquier
#  cloudflared abierto. Úsalo al terminar la expo o si algo quedó colgado.
# ============================================================================
Write-Host "Deteniendo HAMPIQ (backend :8000, frontend :5173, tunel)..." -ForegroundColor Cyan

foreach ($port in 8000, 5173) {
    $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $conns) {
        try {
            Stop-Process -Id $c.OwningProcess -Force -ErrorAction Stop
            Write-Host "  Puerto $port (PID $($c.OwningProcess)) detenido." -ForegroundColor Green
        } catch { Write-Host "  No se pudo detener el PID del puerto $port." -ForegroundColor Yellow }
    }
    if (-not $conns) { Write-Host "  Puerto $port sin proceso escuchando." -ForegroundColor DarkGray }
}

Get-Process cloudflared -ErrorAction SilentlyContinue | ForEach-Object {
    Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue
    Write-Host "  cloudflared (PID $($_.Id)) detenido." -ForegroundColor Green
}

Write-Host "Listo." -ForegroundColor Green
