$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host " Iniciando Simulador CCTV (Python + Node TS + Next.js)" -ForegroundColor Cyan
Write-Host "=====================================================" -ForegroundColor Cyan

# 1. Start Python FastAPI Optical & Report Engine (Port 8001)
$PythonExe = Join-Path $Root "backend-python\.venv\Scripts\python.exe"
$PythonDir = Join-Path $Root "backend-python"
Start-Process -FilePath $PythonExe -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8001" -WorkingDirectory $PythonDir

# 2. Start Node.js + TypeScript API Gateway (Port 4000)
Start-Process -FilePath "npm.cmd" -ArgumentList "--workspace", "backend-node", "run", "start" -WorkingDirectory $Root

# 3. Start Next.js Frontend (Port 3000)
Write-Host ""
Write-Host " -> Motor Python REST : http://127.0.0.1:8001/api/v1/health" -ForegroundColor Green
Write-Host " -> API Node.js TS    : http://127.0.0.1:4000/api/health" -ForegroundColor Green
Write-Host " -> Interfaz Next.js  : http://localhost:3000" -ForegroundColor Yellow
Write-Host ""

Set-Location $Root
npm --workspace frontend run dev
