#!/usr/bin/env bash
set -euo pipefail

SCRIPT_PATH="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ACCOUNT="${1:-account_1}"
MODE="${2:-start}"
export PATH="$HOME/.local/bin:$PATH"

case "$ACCOUNT" in
  account_1|account_2|account_3) ;;
  *)
    echo "Unknown account: $ACCOUNT" >&2
    exit 2
    ;;
esac

LOG_DIR="$ROOT/out/trae_marking/logs"
STATUS_DIR="$ROOT/out/trae_marking/runtime"
PROMPT="$ROOT/out/trae_marking/hermes_${ACCOUNT}_prompt.md"
PID_FILE="$STATUS_DIR/hermes_${ACCOUNT}.pid"
STATUS_FILE="$STATUS_DIR/hermes_${ACCOUNT}_status.json"
MAX_TURNS="${HERMES_MAX_TURNS:-60}"
MAX_CYCLES="${HERMES_MAX_CYCLES:-200}"
NO_PROGRESS_LIMIT="${HERMES_NO_PROGRESS_LIMIT:-1}"
HERMES_MODEL="${HERMES_MODEL:-qwen3-coder-flash}"

mkdir -p "$LOG_DIR" "$STATUS_DIR"

iso_now() {
  python3 -c 'from datetime import datetime; print(datetime.now().astimezone().isoformat(timespec="seconds"))'
}

pid_is_running() {
  local pid="${1:-}"
  [[ "$pid" =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null
}

stop_pid_tree() {
  local pid="${1:-}"
  if ! pid_is_running "$pid"; then
    return 0
  fi
  pkill -TERM -P "$pid" 2>/dev/null || true
  kill "$pid" 2>/dev/null || true
  sleep 2
  pkill -KILL -P "$pid" 2>/dev/null || true
  kill -KILL "$pid" 2>/dev/null || true
}

progress_signature() {
  python3 scripts/trae_marking_ops.py stats --account "$ACCOUNT" |
    python3 -c 'import json,sys; d=json.load(sys.stdin)["accounts"][sys.argv[1]]; print("{}|{}|{}|{}".format(d.get("filled", 0), d.get("empty", 0), d.get("manual_session_pending", 0), d.get("first_actionable_empty", "")))' "$ACCOUNT"
}

no_actionable_rows() {
  python3 scripts/trae_marking_ops.py next --account "$ACCOUNT" --skip-manual-session-pending |
    python3 -c 'import json,sys; data=json.load(sys.stdin); sys.exit(0 if data.get("done") else 1)'
}

csv_is_writable() {
  python3 - "$ROOT/out/trae_marking/${ACCOUNT}_submission_ready.csv" <<'PY'
import sys
from pathlib import Path

path = Path(sys.argv[1])
try:
    with path.open("r+", encoding="utf-8-sig", newline=""):
        pass
except PermissionError as exc:
    print(f"CSV is not writable, likely locked by another Windows app: {path}: {exc}", file=sys.stderr)
    raise SystemExit(1)
PY
}

write_status() {
  local phase="$1"
  local cycle="${2:-0}"
  local signature="${3:-}"
  local exit_code="${4:-}"
  python3 - "$STATUS_FILE" "$ACCOUNT" "$phase" "$cycle" "$signature" "$exit_code" "${LOG_FILE:-}" "${RUN_PROMPT:-}" "$MAX_TURNS" "$MAX_CYCLES" "$NO_PROGRESS_LIMIT" <<'PY'
import json
import os
import sys
from datetime import datetime

path, account, phase, cycle, signature, exit_code, log_file, prompt_file, max_turns, max_cycles, no_progress_limit = sys.argv[1:]
payload = {
    "account": account,
    "pid": os.getpid(),
    "phase": phase,
    "cycle": int(cycle or 0),
    "progress_signature": signature,
    "last_exit_code": None if exit_code == "" else int(exit_code),
    "updated_at": datetime.now().astimezone().isoformat(timespec="seconds"),
    "log_file": log_file,
    "prompt_file": prompt_file,
    "max_turns": int(max_turns),
    "max_cycles": int(max_cycles),
    "no_progress_limit": int(no_progress_limit),
}
with open(path, "w", encoding="utf-8") as f:
    json.dump(payload, f, ensure_ascii=False, indent=2)
    f.write("\n")
PY
}

run_hermes_once() {
  local query
  query="$(cat "$RUN_PROMPT")"
  local cmd=(
    hermes chat
    -Q
    --yolo
    --skills trae-marking-operator
    --max-turns "$MAX_TURNS"
    --source trae-marking
  )
  if [[ -n "$HERMES_MODEL" ]]; then
    cmd+=(-m "$HERMES_MODEL")
  fi
  cmd+=(-q "$query")
  "${cmd[@]}"
}

run_supervisor() {
  cd "$ROOT"
  local cycle=1
  local no_progress_count=0
  local before after exit_code

  while (( cycle <= MAX_CYCLES )); do
    before="$(progress_signature || true)"
    write_status "checking" "$cycle" "$before" ""

    if no_actionable_rows; then
      write_status "done" "$cycle" "$before" 0
      echo "[$(iso_now)] $ACCOUNT has no actionable rows."
      return 0
    fi

    if ! csv_is_writable; then
      write_status "blocked_csv_locked" "$cycle" "$before" 3
      echo "[$(iso_now)] Stopping $ACCOUNT supervisor: submission CSV is locked or not writable."
      return 3
    fi

    echo "[$(iso_now)] Starting Hermes cycle $cycle for $ACCOUNT; progress=$before"
    set +e
    run_hermes_once
    exit_code="$?"
    set -e

    after="$(progress_signature || true)"
    echo "[$(iso_now)] Finished Hermes cycle $cycle for $ACCOUNT; exit=$exit_code; progress=$after"
    write_status "cycle_completed" "$cycle" "$after" "$exit_code"

    if [[ "$after" == "$before" ]]; then
      no_progress_count=$((no_progress_count + 1))
    else
      no_progress_count=0
    fi

    if (( no_progress_count >= NO_PROGRESS_LIMIT )); then
      write_status "stopped_no_progress" "$cycle" "$after" "$exit_code"
      echo "[$(iso_now)] Stopping $ACCOUNT supervisor: no CSV/manual-pending progress after $no_progress_count cycle(s)."
      return "$exit_code"
    fi

    if no_actionable_rows; then
      write_status "done" "$cycle" "$after" 0
      echo "[$(iso_now)] $ACCOUNT completed all actionable rows."
      return 0
    fi

    cycle=$((cycle + 1))
  done

  after="$(progress_signature || true)"
  write_status "stopped_max_cycles" "$MAX_CYCLES" "$after" 0
  echo "[$(iso_now)] Stopping $ACCOUNT supervisor: reached HERMES_MAX_CYCLES=$MAX_CYCLES."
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
    stop_pid_tree "$pid"
    rm -f "$PID_FILE"
    echo "Stopped Hermes runner for $ACCOUNT (pid $pid)."
  else
    echo "No running Hermes runner found for $ACCOUNT."
  fi
  exit 0
fi

if [[ ! -f "$PROMPT" ]]; then
  echo "Prompt not found: $PROMPT" >&2
  exit 2
fi

TS="$(date +%Y%m%d-%H%M%S)"
LOG_FILE="$LOG_DIR/hermes_${ACCOUNT}_${TS}.log"
RUN_PROMPT="$(mktemp "$STATUS_DIR/hermes_${ACCOUNT}_prompt_XXXXXX")"

{
  cat "$PROMPT"
  echo
  echo "本次由守护脚本启动。继续循环直到没有可执行空行、TraeClaw/Trae 环境需要人工处理，或 Hermes 达到 max-turns。"
  echo "每次循环都使用 next --skip-manual-session-pending；如果 Session ID 自动获取失败，即使 Trae 已有真实有效回答，也必须停止并记录状态，等待操作员用 TRAE_ALLOW_MANUAL_PENDING=1 放行，不能自行 mark-row --manual-session-pending 或跳到下一条。"
  echo "守护脚本会在 Hermes 单次会话结束后检查 CSV 进度；有进度就继续下一 cycle，没有进度就停止，避免空转消耗 token。"
  echo "每完成一轮都更新 out/trae_marking/hermes_${ACCOUNT}_execution_status.md；不要启动 delegation、不要 worktree、不要替 Trae 解题。"
} > "$RUN_PROMPT"

cat > "$STATUS_FILE" <<JSON
{
  "account": "$ACCOUNT",
  "pid": null,
  "started_at": "$(iso_now)",
  "log_file": "$LOG_FILE",
  "prompt_file": "$RUN_PROMPT",
  "mode": "$MODE"
}
JSON

if [[ "$MODE" == "worker" ]]; then
  RUN_PROMPT="${3:?Missing worker prompt path}"
  LOG_FILE="${4:?Missing worker log path}"
  run_supervisor
  exit "$?"
fi

if [[ "$MODE" == "foreground" ]]; then
  echo "$$" > "$PID_FILE"
  trap 'rm -f "$PID_FILE"' EXIT
  run_supervisor 2>&1 | tee "$LOG_FILE"
  exit "${PIPESTATUS[0]}"
fi

pid="$(cat "$PID_FILE" 2>/dev/null || true)"
if pid_is_running "$pid"; then
  echo "Hermes runner for $ACCOUNT is already running (pid $pid)."
  echo "Status: $STATUS_FILE"
  exit 0
fi
rm -f "$PID_FILE"

if command -v setsid >/dev/null 2>&1; then
  setsid bash "$SCRIPT_PATH" "$ACCOUNT" worker "$RUN_PROMPT" "$LOG_FILE" > "$LOG_FILE" 2>&1 < /dev/null &
else
  nohup bash "$SCRIPT_PATH" "$ACCOUNT" worker "$RUN_PROMPT" "$LOG_FILE" > "$LOG_FILE" 2>&1 < /dev/null &
fi
PID="$!"
echo "$PID" > "$PID_FILE"

cat > "$STATUS_FILE" <<JSON
{
  "account": "$ACCOUNT",
  "pid": $PID,
  "started_at": "$(iso_now)",
  "log_file": "$LOG_FILE",
  "prompt_file": "$RUN_PROMPT",
  "mode": "background"
}
JSON

echo "Started Hermes Trae marking runner for $ACCOUNT"
echo "PID: $PID"
echo "Log: $LOG_FILE"
echo "Status: $STATUS_FILE"
