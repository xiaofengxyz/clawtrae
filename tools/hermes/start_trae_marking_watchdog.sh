#!/usr/bin/env bash
set -euo pipefail

SCRIPT_PATH="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ACCOUNT="${1:-account_1}"
MODE="${2:-start}"

case "$ACCOUNT" in
  account_1|account_2|account_3) ;;
  *)
    echo "Unknown account: $ACCOUNT" >&2
    exit 2
    ;;
esac

RUNTIME="$ROOT/out/trae_marking/runtime"
LOG_DIR="$ROOT/out/trae_marking/logs"
PID_FILE="$RUNTIME/hermes_${ACCOUNT}_watchdog.pid"
STATUS_FILE="$RUNTIME/hermes_${ACCOUNT}_watchdog_status.json"
mkdir -p "$RUNTIME" "$LOG_DIR"

iso_now() {
  python3 -c 'from datetime import datetime; print(datetime.now().astimezone().isoformat(timespec="seconds"))'
}

pid_is_running() {
  local pid="${1:-}"
  [[ "$pid" =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null
}

stop_pid() {
  local pid="${1:-}"
  if ! pid_is_running "$pid"; then
    return 0
  fi
  kill "$pid" 2>/dev/null || true
  sleep 1
  kill -KILL "$pid" 2>/dev/null || true
}

if [[ "$MODE" == "status" ]]; then
  pid="$(cat "$PID_FILE" 2>/dev/null || true)"
  if pid_is_running "$pid"; then
    echo "{\"account\":\"$ACCOUNT\",\"running\":true,\"pid\":$pid,\"status_file\":\"$STATUS_FILE\"}"
  else
    echo "{\"account\":\"$ACCOUNT\",\"running\":false,\"pid_file\":\"$PID_FILE\",\"status_file\":\"$STATUS_FILE\"}"
  fi
  exit 0
fi

if [[ "$MODE" == "stop" ]]; then
  pid="$(cat "$PID_FILE" 2>/dev/null || true)"
  if pid_is_running "$pid"; then
    stop_pid "$pid"
    rm -f "$PID_FILE"
    echo "Stopped Hermes watchdog for $ACCOUNT (pid $pid)."
  else
    echo "No running Hermes watchdog found for $ACCOUNT."
  fi
  exit 0
fi

if [[ "$MODE" == "foreground" ]]; then
  cd "$ROOT"
  echo "$$" > "$PID_FILE"
  trap 'rm -f "$PID_FILE"' EXIT
  python3 tools/hermes/trae_marking_watchdog.py "$ACCOUNT" "${@:3}"
  exit "$?"
fi

pid="$(cat "$PID_FILE" 2>/dev/null || true)"
if pid_is_running "$pid"; then
  echo "Hermes watchdog for $ACCOUNT is already running (pid $pid)."
  echo "Status: $STATUS_FILE"
  exit 0
fi
rm -f "$PID_FILE"

LOG_FILE="$LOG_DIR/hermes_${ACCOUNT}_watchdog_$(date +%Y%m%d-%H%M%S).log"
if command -v setsid >/dev/null 2>&1; then
  setsid bash "$SCRIPT_PATH" "$ACCOUNT" foreground "${@:3}" > "$LOG_FILE" 2>&1 < /dev/null &
else
  nohup bash "$SCRIPT_PATH" "$ACCOUNT" foreground "${@:3}" > "$LOG_FILE" 2>&1 < /dev/null &
fi
PID="$!"
echo "$PID" > "$PID_FILE"

cat > "$STATUS_FILE" <<JSON
{
  "account": "$ACCOUNT",
  "pid": $PID,
  "started_at": "$(iso_now)",
  "log_file": "$LOG_FILE",
  "mode": "background"
}
JSON

echo "Started Hermes watchdog for $ACCOUNT"
echo "PID: $PID"
echo "Log: $LOG_FILE"
echo "Status: $STATUS_FILE"
