#!/usr/bin/env bash
# Run the whole SentinelAI site from Python only: API + prebuilt web/dist on http://localhost:8000
set -euo pipefail
cd "$(dirname "$0")/.."
PYTHONPATH=src exec python -m uvicorn sentinel.api.main:app --port 8000
