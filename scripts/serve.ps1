# Run the whole SentinelAI site from Python only (no Node needed): API + prebuilt web/dist.
# Usage (PowerShell, repo root):  .\scripts\serve.ps1   then open http://localhost:8000
$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
$py = if (Test-Path ".venv\Scripts\python.exe") { ".venv\Scripts\python.exe" } elseif (Get-Command py -ErrorAction SilentlyContinue) { "py" } else { "python" }
$env:PYTHONPATH = "src"
& $py -m uvicorn sentinel.api.main:app --port 8000
