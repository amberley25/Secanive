# Start the SentinelAI API (port 8000) and web app (port 5173) on Windows.
# Usage (PowerShell, from the repo root):  .\scripts\dev.ps1   then open http://localhost:5173
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$py = if (Test-Path ".venv\Scripts\python.exe") { ".venv\Scripts\python.exe" } elseif (Get-Command py -ErrorAction SilentlyContinue) { "py" } else { "python" }
& $py -c "import fastapi, uvicorn, multipart" 2>$null
if ($LASTEXITCODE -ne 0) { & $py -m pip install -r requirements.txt }
if (-not (Test-Path "web\node_modules")) { Push-Location web; npm ci; Pop-Location }
$env:PYTHONPATH = "src"
$api = Start-Process -PassThru -NoNewWindow $py -ArgumentList "-m","uvicorn","sentinel.api.main:app","--port","8000"
try { Push-Location web; npx vite --port 5173 } finally { Pop-Location; Stop-Process -Id $api.Id -ErrorAction SilentlyContinue }
