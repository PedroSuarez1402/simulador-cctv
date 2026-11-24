$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " Simulador CCTV — MODO DESARROLLO (Hot-Reload Activo)" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

$PythonExe = Join-Path $Root "backend-python\.venv\Scripts\python.exe"
$PythonDir = Join-Path $Root "backend-python"

$ChildProcesses = @()

try {
    # 1. Motor Python FastAPI con recarga automática (--reload) en puerto 8001
    $pyProc = Start-Process -FilePath $PythonExe `
        -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8001", "--reload" `
        -WorkingDirectory $PythonDir `
        -PassThru
    $ChildProcesses += $pyProc

    # 2. Backend Node.js + TypeScript con recarga automática (tsx watch) en puerto 4000
    $nodeProc = Start-Process -FilePath "npm.cmd" `
        -ArgumentList "--workspace", "backend-node", "run", "dev" `
        -WorkingDirectory $Root `
        -PassThru
    $ChildProcesses += $nodeProc

    Write-Host ""
    Write-Host " [DEV] Motor Python (--reload) : http://127.0.0.1:8001/api/v1/health" -ForegroundColor Green
    Write-Host " [DEV] API Node.js (tsx watch) : http://127.0.0.1:4000/api/health" -ForegroundColor Green
    Write-Host " [DEV] Interfaz Next.js (HMR)  : http://localhost:3000" -ForegroundColor Yellow
    Write-Host " Presiona Ctrl+C para detener todos los servicios automaticamente." -ForegroundColor DarkGray
    Write-Host ""

    # 3. Frontend Next.js en modo desarrollo (Fast Refresh) en primer plano
    Set-Location $Root
    npm --workspace frontend run dev
}
finally {
    Write-Host "`nDeteniendo servicios de desarrollo..." -ForegroundColor DarkYellow
    foreach ($proc in $ChildProcesses) {
        if ($proc -and -not $proc.HasExited) {
            taskkill /PID $proc.Id /T /F 2>$null | Out-Null
        }
    }
}
