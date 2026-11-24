param(
    [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$env:NODE_ENV = "production"

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " Simulador CCTV — MODO PRODUCCION" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

if (-not $SkipBuild) {
    Write-Host "`n[1/2] Compilando Backend Node.js (tsc -> dist/)..." -ForegroundColor Yellow
    Set-Location $Root
    npm --workspace backend-node run build
    if ($LASTEXITCODE -ne 0) {
        throw "Error compilando backend-node."
    }

    Write-Host "`n[2/2] Compilando Frontend Next.js (next build)..." -ForegroundColor Yellow
    npm --workspace frontend run build
    if ($LASTEXITCODE -ne 0) {
        throw "Error compilando frontend."
    }
}

$PythonExe = Join-Path $Root "backend-python\.venv\Scripts\python.exe"
$PythonDir = Join-Path $Root "backend-python"
$ChildProcesses = @()

try {
    # 1. Motor Python FastAPI en modo produccion (sin --reload) en puerto 8001
    $pyProc = Start-Process -FilePath $PythonExe `
        -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8001" `
        -WorkingDirectory $PythonDir `
        -PassThru
    $ChildProcesses += $pyProc

    # 2. Backend Node.js compilado (node dist/server.js) en puerto 4000
    $nodeProc = Start-Process -FilePath "npm.cmd" `
        -ArgumentList "--workspace", "backend-node", "run", "start:prod" `
        -WorkingDirectory $Root `
        -PassThru
    $ChildProcesses += $nodeProc

    Write-Host ""
    Write-Host " [PROD] Motor Python (uvicorn)  : http://127.0.0.1:8001/api/v1/health" -ForegroundColor Green
    Write-Host " [PROD] API Node.js (dist/JS)   : http://127.0.0.1:4000/api/health" -ForegroundColor Green
    Write-Host " [PROD] Interfaz Next.js (start): http://localhost:3000" -ForegroundColor Yellow
    Write-Host " Presiona Ctrl+C para detener todos los servicios." -ForegroundColor DarkGray
    Write-Host ""

    # 3. Frontend Next.js en modo produccion (next start) en primer plano
    Set-Location $Root
    npm --workspace frontend run start
}
finally {
    Write-Host "`nDeteniendo servicios de produccion..." -ForegroundColor DarkYellow
    foreach ($proc in $ChildProcesses) {
        if ($proc -and -not $proc.HasExited) {
            taskkill /PID $proc.Id /T /F 2>$null | Out-Null
        }
    }
}
