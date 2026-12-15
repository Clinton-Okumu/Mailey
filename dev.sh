#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Load Backend/.env if present
if [[ -f "$ROOT_DIR/Backend/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "$ROOT_DIR/Backend/.env"
  set +a
fi

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "Error: DATABASE_URL is not set."
  echo "Create Backend/.env (see Backend/.env.example) or export DATABASE_URL before running ./dev.sh"
  exit 1
fi

PIDS=()

cleanup() {
  echo ""
  echo "Stopping Mailey dev servers..."
  for pid in "${PIDS[@]:-}"; do
    if kill -0 "$pid" 2>/dev/null; then
      pkill -P "$pid" 2>/dev/null || true
      kill "$pid" 2>/dev/null || true
    fi
  done
  wait 2>/dev/null || true
}

trap cleanup INT TERM EXIT

echo "Building Mailey Backend..."
(cd "$ROOT_DIR/Backend" && go build -o /tmp/mailey-dev .)

echo "Starting Mailey Backend (http://localhost:${PORT:-8080}) and Frontend (http://localhost:5173)..."

(cd "$ROOT_DIR/Backend" && exec /tmp/mailey-dev) > >(awk '{print "[backend]  " $0; fflush()}') 2>&1 &
PIDS+=($!)

(cd "$ROOT_DIR/Frontend" && exec ./node_modules/.bin/vite) > >(awk '{print "[frontend] " $0; fflush()}') 2>&1 &
PIDS+=($!)

# Wait until either process exits
while true; do
  for pid in "${PIDS[@]}"; do
    if ! kill -0 "$pid" 2>/dev/null; then
      exit 0
    fi
  done
  sleep 1
done
