#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_PORT="${TAX_BACKEND_PORT:-8000}"
FRONTEND_PORT="${TAX_FRONTEND_PORT:-3000}"

cleanup() {
  if [[ -n "${BACK_PID:-}" ]]; then
    kill "$BACK_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

echo "Starting FintechDataLLC Python backend on http://127.0.0.1:${BACKEND_PORT} ..."
(
  cd "$ROOT_DIR"
  "$ROOT_DIR/backend/.venv/bin/uvicorn" backend.main:app --host 127.0.0.1 --port "$BACKEND_PORT"
) &
BACK_PID=$!

echo "Starting FintechDataLLC Next.js frontend on http://127.0.0.1:${FRONTEND_PORT} ..."
export PATH="$ROOT_DIR/.tools/bin:$PATH"
export TAX_BACKEND_ORIGIN="http://127.0.0.1:${BACKEND_PORT}"
cd "$ROOT_DIR/frontend"
exec "$ROOT_DIR/.tools/bin/pnpm" exec next start -p "$FRONTEND_PORT" -H 127.0.0.1
