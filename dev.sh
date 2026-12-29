#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/Backend"
BACKEND_BIN="$(mktemp "${TMPDIR:-/tmp}/mailey-dev.XXXXXX")"
trap 'rm -f "$BACKEND_BIN"' EXIT

# Load Backend/.env if present. Values are parsed as data (never executed):
# only KEY=value lines with a valid shell identifier key are exported, and
# surrounding single/double quotes are stripped.
load_env_file() {
  local env_file="$1" line key value
  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line%$'\r'}"
    [[ "$line" =~ ^[[:space:]]*(#|$) ]] && continue
    line="${line#"${line%%[![:space:]]*}"}"
    key="${line%%=*}"
    [[ "$key" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || continue
    value="${line#*=}"
    value="${value% }"
    if [[ ${#value} -ge 2 && ${value:0:1} == '"' && ${value: -1} == '"' ]]; then
      value="${value:1:${#value}-2}"
    elif [[ ${#value} -ge 2 && ${value:0:1} == "'" && ${value: -1} == "'" ]]; then
      value="${value:1:${#value}-2}"
    fi
    export "$key=$value"
  done < "$env_file"
}

if [[ -f "$BACKEND_DIR/.env" ]]; then
  load_env_file "$BACKEND_DIR/.env"
fi

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "Error: DATABASE_URL is not set."
  echo "Create Backend/.env (see Backend/.env.example) or export DATABASE_URL before running ./dev.sh"
  exit 1
fi

WATCHER_PID=""
EVENT_PIPE=""
EVENT_DIR=""
FRONTEND_PID=""
SITE_PID=""
ADMIN_PID=""
BACKEND_PID=""
BACKEND_STARTED=0

cleanup() {
  trap - INT TERM EXIT
  echo ""
  echo "Stopping Mailey dev servers..."
  if [[ -n "$WATCHER_PID" ]] && kill -0 "$WATCHER_PID" 2>/dev/null; then
    kill -TERM "$WATCHER_PID" 2>/dev/null || true
  fi
  if [[ -n "$FRONTEND_PID" ]] && kill -0 "$FRONTEND_PID" 2>/dev/null; then
    pkill -TERM -P "$FRONTEND_PID" 2>/dev/null || true
    kill -TERM "$FRONTEND_PID" 2>/dev/null || true
  fi
  if [[ -n "$SITE_PID" ]] && kill -0 "$SITE_PID" 2>/dev/null; then
    pkill -TERM -P "$SITE_PID" 2>/dev/null || true
    kill -TERM "$SITE_PID" 2>/dev/null || true
  fi
  if [[ -n "$ADMIN_PID" ]] && kill -0 "$ADMIN_PID" 2>/dev/null; then
    pkill -TERM -P "$ADMIN_PID" 2>/dev/null || true
    kill -TERM "$ADMIN_PID" 2>/dev/null || true
  fi
  if [[ -n "$BACKEND_PID" ]] && kill -0 "$BACKEND_PID" 2>/dev/null; then
    pkill -TERM -P "$BACKEND_PID" 2>/dev/null || true
    kill -TERM "$BACKEND_PID" 2>/dev/null || true
    wait "$BACKEND_PID" 2>/dev/null || true
  fi
  if [[ -n "$EVENT_PIPE" ]]; then
    exec 3>&- 2>/dev/null || true
    rm -f "$EVENT_PIPE"
  fi
  if [[ -n "$EVENT_DIR" ]]; then
    rmdir "$EVENT_DIR" 2>/dev/null || true
  fi
  wait 2>/dev/null || true
  echo "Stopped."
}
trap cleanup INT TERM EXIT

build_backend() {
  echo "[backend]  building..."
  if ! (cd "$BACKEND_DIR" && go build -o "$BACKEND_BIN" .); then
    echo "[backend]  build failed — keeping previous version running. Fix the error and save to reload."
    return 1
  fi
  return 0
}

run_backend() {
  cd "$BACKEND_DIR"
  if [[ -f .env ]]; then
    load_env_file .env
  fi
  exec "$BACKEND_BIN"
}

start_backend() {
  (run_backend) > >(awk '{print "[backend]  " $0; fflush()}') 2>&1 &
  BACKEND_PID=$!
  BACKEND_STARTED=1
}

stop_backend() {
  if [[ -n "$ADMIN_PID" ]] && kill -0 "$ADMIN_PID" 2>/dev/null; then
    pkill -TERM -P "$ADMIN_PID" 2>/dev/null || true
    kill -TERM "$ADMIN_PID" 2>/dev/null || true
  fi
  if [[ -n "$BACKEND_PID" ]] && kill -0 "$BACKEND_PID" 2>/dev/null; then
    pkill -TERM -P "$BACKEND_PID" 2>/dev/null || true
    kill -TERM "$BACKEND_PID" 2>/dev/null || true
    for _ in $(seq 1 50); do
      kill -0 "$BACKEND_PID" 2>/dev/null || break
      sleep 0.1
    done
    if kill -0 "$BACKEND_PID" 2>/dev/null; then
      pkill -KILL -P "$BACKEND_PID" 2>/dev/null || true
      kill -KILL "$BACKEND_PID" 2>/dev/null || true
    fi
    wait "$BACKEND_PID" 2>/dev/null || true
  fi
  BACKEND_PID=""
  BACKEND_STARTED=0
}

echo "Building Mailey Backend..."
if build_backend; then
  INITIAL_BUILD_OK=1
else
  INITIAL_BUILD_OK=0
  echo "[backend]  initial build failed; waiting for changes..."
fi

# Watch Backend/ for changes and reload the Go server. Vite already hot-reloads Frontend/.
if command -v inotifywait >/dev/null 2>&1; then
  EVENT_DIR="$(mktemp -d "${TMPDIR:-/tmp}/mailey-dev-events.XXXXXX")"
  EVENT_PIPE="$EVENT_DIR/events"
  mkfifo "$EVENT_PIPE"
  exec 3<> "$EVENT_PIPE"
  inotifywait -m -r \
    -e close_write,create,delete,move \
    --format '%w%f' \
    --exclude '(^|/)(\.git|node_modules|dist)(/|$)' \
    "$BACKEND_DIR" > "$EVENT_PIPE" 2>/dev/null &
  WATCHER_PID=$!
else
  echo "[backend]  inotifywait not found — backend hot reload disabled (install inotify-tools)."
fi

SITE_PORT="${SITE_PORT:-5174}"
ADMIN_PORT="${ADMIN_PORT:-5175}"

echo "Starting Mailey Backend (http://localhost:${PORT:-8080}), Frontend (http://localhost:5173), Site (http://localhost:${SITE_PORT}), and Admin (http://localhost:${ADMIN_PORT})..."

(cd "$ROOT_DIR/Frontend" && exec ./node_modules/.bin/vite) > >(awk '{print "[frontend] " $0; fflush()}') 2>&1 &
FRONTEND_PID=$!

(cd "$ROOT_DIR/Site" && exec ./node_modules/.bin/vite --port "$SITE_PORT") > >(awk '{print "[site]     " $0; fflush()}') 2>&1 &
SITE_PID=$!

if [[ -x "$ROOT_DIR/Admin/node_modules/.bin/vite" ]]; then
  (cd "$ROOT_DIR/Admin" && exec ./node_modules/.bin/vite --port "$ADMIN_PORT") > >(awk '{print "[admin]    " $0; fflush()}') 2>&1 &
  ADMIN_PID=$!
else
  echo "[admin]    dependencies not installed — run 'pnpm --dir Admin install' to enable the admin app."
fi

if [[ "$INITIAL_BUILD_OK" -eq 1 ]]; then
  start_backend
  echo "[backend]  running (hot reload active)"
fi

while true; do
  if [[ -n "$WATCHER_PID" ]]; then
    if IFS= read -t 1 -r changed <&3; then
      case "$changed" in
        *.go|*.env|*/go.mod|*/go.sum)
          # Debounce rapid save events (editors often emit several writes).
          sleep 0.15
          while IFS= read -t 0.05 -r _ <&3; do :; done
          echo "[backend]  change detected: ${changed#"$ROOT_DIR"/} — reloading..."
          if build_backend; then
            stop_backend
            start_backend
            echo "[backend]  reloaded"
          fi
          ;;
      esac
    fi
  else
    sleep 1
  fi

  if [[ "$BACKEND_STARTED" -eq 1 ]] && ! kill -0 "$BACKEND_PID" 2>/dev/null; then
    echo "[backend]  process exited — waiting for file changes to reload."
    BACKEND_STARTED=0
    BACKEND_PID=""
  fi

  if ! kill -0 "$FRONTEND_PID" 2>/dev/null; then
    echo "[frontend] exited; stopping dev servers."
    exit 0
  fi

  if ! kill -0 "$SITE_PID" 2>/dev/null; then
    echo "[site] exited; stopping dev servers."
    exit 0
  fi

  if [[ -n "$ADMIN_PID" ]] && ! kill -0 "$ADMIN_PID" 2>/dev/null; then
    echo "[admin] exited; stopping dev servers."
    exit 0
  fi
done
