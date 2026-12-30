#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PYTHON="$SCRIPT_DIR/.venv/bin/python"

if [[ ! -x "$PYTHON" ]]; then
  printf 'K9 Sidescreen virtual environment is missing. Set it up with:\n' >&2
  printf '  python3 -m venv "%s/.venv"\n' "$SCRIPT_DIR" >&2
  printf '  "%s/.venv/bin/python" -m pip install -r "%s/requirements.txt"\n' "$SCRIPT_DIR" "$SCRIPT_DIR" >&2
  exit 1
fi

export NATS_URL="${NATS_URL:-nats://localhost:4222}"
HOST="${K9_SIDESCREEN_HOST:-0.0.0.0}"
PORT="${K9_SIDESCREEN_PORT:-8081}"

exec "$PYTHON" -m uvicorn app:app \
  --app-dir "$SCRIPT_DIR" \
  --host "$HOST" \
  --port "$PORT"
