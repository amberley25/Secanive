#!/usr/bin/env bash
# Start the SentinelAI API (port 8000) and web app (port 5173) for local development.
# Usage: scripts/dev.sh        then open http://localhost:5173
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
python -c "import fastapi, uvicorn, multipart" 2>/dev/null || pip install -r requirements.txt
[ -d web/node_modules ] || (cd web && npm ci)
PYTHONPATH=src python -m uvicorn sentinel.api.main:app --port 8000 --reload --reload-dir src &
API=$!
trap 'kill $API 2>/dev/null' EXIT
cd web && npx vite --port 5173
