#!/usr/bin/env bash
set -euo pipefail

PROJECT_PATH=""
PORT="${TRAECLAW_PORT:-8787}"
RUNTIME_DIR="${TRAECLAW_RUNTIME_DIR:-$(npm root -g)/traeclaw/runtime/traeapi}"
DEBUG_PORT="${TRAE_DEBUG_PORT:-9333}"
UI_SETTLE_SECONDS="${TRAE_UI_SETTLE_SECONDS:-20}"
FORCE_FRESH=0
FOREGROUND=0

usage() {
  cat <<'EOF'
Usage: start-traeclaw-macos.sh --project-path <path> [--force-fresh] [--foreground]

Options:
  --project-path <path>  Project directory to open in Trae CN.
  --port <port>          TraeClaw gateway port. Default: 8787.
  --runtime-dir <path>   TraeClaw runtime directory.
  --debug-port <port>    Trae remote debugging port. Default: 9333.
  --ui-settle-seconds N  Extra startup settle time. Default: 20.
  --force-fresh          Stop existing TraeClaw gateway and force a fresh window.
  --foreground           Run quickstart in the foreground.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --project-path|-ProjectPath)
      PROJECT_PATH="${2:?Missing project path}"
      shift 2
      ;;
    --port|-Port)
      PORT="${2:?Missing port}"
      shift 2
      ;;
    --runtime-dir|-RuntimeDir)
      RUNTIME_DIR="${2:?Missing runtime dir}"
      shift 2
      ;;
    --debug-port|-DebugPort)
      DEBUG_PORT="${2:?Missing debug port}"
      shift 2
      ;;
    --ui-settle-seconds|-UiSettleSeconds)
      UI_SETTLE_SECONDS="${2:?Missing settle seconds}"
      shift 2
      ;;
    --force-fresh|-ForceFresh)
      FORCE_FRESH=1
      shift
      ;;
    --foreground|-Foreground)
      FOREGROUND=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown argument: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

if [[ -z "$PROJECT_PATH" ]]; then
  echo "Missing --project-path" >&2
  usage >&2
  exit 2
fi

if [[ ! -d "$RUNTIME_DIR" ]]; then
  echo "TraeClaw runtime not found: $RUNTIME_DIR. Install with: npm install -g traeclaw" >&2
  exit 2
fi

TRAE_BIN="${TRAE_BIN:-/Applications/Trae CN.app/Contents/MacOS/Electron}"
if [[ ! -x "$TRAE_BIN" ]]; then
  echo "Trae executable not found: $TRAE_BIN" >&2
  exit 2
fi
unset ELECTRON_RUN_AS_NODE

mkdir -p "$PROJECT_PATH"
mkdir -p "$RUNTIME_DIR/.runtime"

ENV_FILE="$RUNTIME_DIR/.env"
PROFILE_DIR="${TRAE_QUICKSTART_USER_DATA_DIR:-$RUNTIME_DIR/.runtime/trae-quickstart-profile}"
SOURCE_PROFILE="${TRAE_QUICKSTART_PROFILE_SEED_SOURCE_DIR:-$HOME/Library/Application Support/Trae CN}"

python3 - "$ENV_FILE" "$TRAE_BIN" "$PROJECT_PATH" "$PORT" "$DEBUG_PORT" "$PROFILE_DIR" "$SOURCE_PROFILE" "$FORCE_FRESH" <<'PY'
from pathlib import Path
import sys

env_file, trae_bin, project_path, port, debug_port, profile_dir, source_profile, force_fresh = sys.argv[1:]
path = Path(env_file)
existing = {}
if path.exists():
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.strip() and not line.lstrip().startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            existing[key.strip()] = value.strip()

updates = {
    "TRAE_BIN": trae_bin,
    "TRAE_PROJECT_PATH": project_path,
    "TRAE_QUICKSTART_PROJECT_PATH": project_path,
    "TRAE_QUICKSTART_FORCE_FRESH_WINDOW": force_fresh,
    "TRAE_QUICKSTART_USE_ISOLATED_PROFILE": "1",
    "TRAE_QUICKSTART_USER_DATA_DIR": profile_dir,
    "TRAE_QUICKSTART_PROFILE_SEED": "1",
    "TRAE_QUICKSTART_PROFILE_SEED_SOURCE_DIR": source_profile,
    "TRAE_QUICKSTART_REMOTE_DEBUGGING_PORT": debug_port,
    "TRAE_REMOTE_DEBUGGING_PORT": debug_port,
    "TRAE_QUICKSTART_OPEN_CHAT": "0",
    "TRAE_RESPONSE_TIMEOUT_MS": "600000",
    "TRAE_SESSION_PREPARE_TIMEOUT_MS": "20000",
    "TRAE_CDP_TARGET_TITLE_CONTAINS": Path(project_path).name,
    "TRAE_CDP_TARGET_URL_CONTAINS": "",
    "HOST": "127.0.0.1",
    "PORT": port,
}
existing.update(updates)
path.write_text("\n".join(f"{k}={v}" for k, v in existing.items()) + "\n", encoding="utf-8")
PY

if [[ "$FORCE_FRESH" == "1" ]]; then
  pkill -f "$RUNTIME_DIR/scripts/start-gateway.js" 2>/dev/null || true
  pkill -f "remote-debugging-port=$DEBUG_PORT" 2>/dev/null || true
  pkill -f "$PROFILE_DIR" 2>/dev/null || true
  sleep 2
fi

wait_for_cdp() {
  local deadline=$((SECONDS + 60))
  while (( SECONDS < deadline )); do
    if curl -fsS "http://127.0.0.1:$DEBUG_PORT/json/version" >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done
  echo "Trae did not expose CDP on port $DEBUG_PORT." >&2
  return 1
}

run_gateway() {
  cd "$RUNTIME_DIR"
  unset ELECTRON_RUN_AS_NODE
  export TRAE_BIN TRAE_PROJECT_PATH="$PROJECT_PATH" TRAE_QUICKSTART_PROJECT_PATH="$PROJECT_PATH"
  export TRAE_QUICKSTART_FORCE_FRESH_WINDOW="$FORCE_FRESH"
  export TRAE_QUICKSTART_USE_ISOLATED_PROFILE=1
  export TRAE_QUICKSTART_USER_DATA_DIR="$PROFILE_DIR"
  export TRAE_QUICKSTART_PROFILE_SEED=1
  export TRAE_QUICKSTART_PROFILE_SEED_SOURCE_DIR="$SOURCE_PROFILE"
  export TRAE_QUICKSTART_REMOTE_DEBUGGING_PORT="$DEBUG_PORT"
  export TRAE_REMOTE_DEBUGGING_PORT="$DEBUG_PORT"
  export TRAE_QUICKSTART_OPEN_CHAT=0
  export TRAE_RESPONSE_TIMEOUT_MS=600000
  export TRAE_SESSION_PREPARE_TIMEOUT_MS=20000
  export TRAE_CDP_TARGET_TITLE_CONTAINS="$(basename "$PROJECT_PATH")"
  export TRAE_CDP_TARGET_URL_CONTAINS=""
  export HOST=127.0.0.1
  export PORT="$PORT"

  if ! curl -fsS "http://127.0.0.1:$DEBUG_PORT/json/version" >/dev/null 2>&1; then
    echo "Launching Trae CN for project: $PROJECT_PATH"
    "$TRAE_BIN" \
      "--user-data-dir=$PROFILE_DIR" \
      "--remote-debugging-port=$DEBUG_PORT" \
      "$PROJECT_PATH" &
    echo "Trae PID: $!"
  fi

  wait_for_cdp
  if [[ "$UI_SETTLE_SECONDS" =~ ^[0-9]+$ ]] && (( UI_SETTLE_SECONDS > 0 )); then
    sleep "$UI_SETTLE_SECONDS"
  fi
  exec node scripts/start-gateway.js
}

if [[ "$FOREGROUND" == "1" ]]; then
  run_gateway
  exit $?
fi

LOG_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)/out/trae_marking/logs"
mkdir -p "$LOG_DIR"
LOG_FILE="$LOG_DIR/traeclaw_macos_$(date +%Y%m%d-%H%M%S).log"
nohup bash "$0" \
  --project-path "$PROJECT_PATH" \
  --port "$PORT" \
  --runtime-dir "$RUNTIME_DIR" \
  --debug-port "$DEBUG_PORT" \
  --ui-settle-seconds "$UI_SETTLE_SECONDS" \
  --foreground \
  $([[ "$FORCE_FRESH" == "1" ]] && printf '%s' '--force-fresh') \
  > "$LOG_FILE" 2>&1 < /dev/null &

echo "Started TraeClaw macOS quickstart for project: $PROJECT_PATH"
echo "PID: $!"
echo "Log: $LOG_FILE"
echo "Health: http://127.0.0.1:$PORT/health"
echo "Ready:  http://127.0.0.1:$PORT/ready"
