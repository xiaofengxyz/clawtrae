#!/usr/bin/env python3
"""Deterministic watchdog for a Hermes-driven Trae marking account.

This process is intentionally not an agent. It does not judge task quality and
does not solve coding prompts. It records progress, captures Trae diagnostics,
and can perform one conservative loop recovery for the current row.
"""

from __future__ import annotations

import argparse
import json
import os
import platform
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "out" / "trae_marking"
RUNTIME = OUT / "runtime"
DIAGNOSTICS = OUT / "session_probe_diagnostics"
LOG_DIR = OUT / "logs"
ACCOUNTS = {"account_1", "account_2", "account_3"}


def now_iso() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


def parse_iso(value: str) -> float:
    if not value:
        return time.time()
    try:
        return datetime.fromisoformat(value).timestamp()
    except ValueError:
        return time.time()


def run_json(cmd: list[str], timeout: int = 30) -> dict[str, Any]:
    proc = subprocess.run(
        cmd,
        cwd=ROOT,
        text=True,
        encoding="utf-8",
        errors="replace",
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        timeout=timeout,
        check=False,
    )
    if proc.returncode != 0 and not proc.stdout.strip():
        return {"ok": False, "returncode": proc.returncode, "stderr": proc.stderr.strip()}
    try:
        return json.loads(proc.stdout)
    except json.JSONDecodeError:
        return {
            "ok": False,
            "returncode": proc.returncode,
            "stdout": proc.stdout[-2000:],
            "stderr": proc.stderr[-2000:],
        }


def run_cmd(cmd: list[str], timeout: int = 120) -> tuple[int, str, str]:
    proc = subprocess.run(
        cmd,
        cwd=ROOT,
        text=True,
        encoding="utf-8",
        errors="replace",
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        timeout=timeout,
        check=False,
    )
    return proc.returncode, proc.stdout.strip(), proc.stderr.strip()


def progress_signature(stats: dict[str, Any], account: str) -> str:
    data = stats.get("accounts", {}).get(account, {})
    return "{}|{}|{}|{}".format(
        data.get("filled", 0),
        data.get("empty", 0),
        data.get("manual_session_pending", 0),
        data.get("first_actionable_empty") or "",
    )


def current_row(account: str) -> dict[str, Any]:
    return run_json(
        ["python3", "scripts/trae_marking_ops.py", "next", "--account", account, "--skip-manual-session-pending"],
        timeout=30,
    )


def account_stats(account: str) -> dict[str, Any]:
    return run_json(["python3", "scripts/trae_marking_ops.py", "stats", "--account", account], timeout=30)


def hermes_status(account: str) -> dict[str, Any]:
    return run_json(["bash", "tools/hermes/start_trae_marking_account.sh", account, "status"], timeout=15)


def trae_status() -> dict[str, Any]:
    return run_json(["python3", "tools/traeclaw/traeclaw_client.py", "status"], timeout=20)


def probe_diagnostics(account: str, row: dict[str, Any]) -> dict[str, Any]:
    task_id = row.get("task_id") or "unknown"
    round_no = row.get("round_no") or "unknown"
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    dump_path = DIAGNOSTICS / f"watchdog_{account}_{task_id}_round_{round_no}_{stamp}.json"
    proc = subprocess.run(
        [
            "node",
            "tools/traeclaw/trae_session_id_probe.js",
            "--diagnose",
            "--dump-diagnostics",
            str(dump_path),
        ],
        cwd=ROOT,
        text=True,
        encoding="utf-8",
        errors="replace",
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        timeout=45,
        check=False,
    )
    try:
        payload = json.loads(proc.stdout)
    except json.JSONDecodeError:
        payload = load_json(dump_path)
        if not payload:
            payload = {
                "ok": False,
                "returncode": proc.returncode,
                "stdout": proc.stdout[-2000:],
                "stderr": proc.stderr[-2000:],
            }
    payload["dump_path"] = str(dump_path)
    return payload


def load_json(path: Path) -> dict[str, Any]:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return {}


def write_json(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def append_log(path: Path, message: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a", encoding="utf-8") as f:
        f.write(f"[{now_iso()}] {message}\n")


def task_round_key(row: dict[str, Any]) -> str:
    return f"{row.get('task_id') or 'unknown'}:round_{row.get('round_no') or 'unknown'}"


def recover_current_row(account: str, row: dict[str, Any], log_file: Path) -> dict[str, Any]:
    task_id = row.get("task_id")
    project_dir_windows = row.get("project_dir_windows")
    project_dir_host = row.get("project_dir_wsl") or project_dir_windows
    if not task_id or not project_dir_host:
        return {"ok": False, "reason": "missing task_id or project directory"}

    steps: list[dict[str, Any]] = []
    if platform.system() == "Darwin":
        start_traeclaw_cmd = [
            "bash",
            "tools/traeclaw/start-traeclaw-macos.sh",
            "--project-path",
            project_dir_host,
            "--force-fresh",
        ]
    else:
        start_traeclaw_cmd = [
            "powershell.exe",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            "tools/traeclaw/start-traeclaw-windows.ps1",
            "-ProjectPath",
            project_dir_windows,
            "-ForceFresh",
        ]
    commands = [
        ["bash", "tools/hermes/start_trae_marking_account.sh", account, "stop"],
        ["python3", "scripts/trae_marking_ops.py", "restore-snapshot", "--account", account, "--task-id", task_id],
        start_traeclaw_cmd,
        ["python3", "tools/traeclaw/traeclaw_client.py", "wait-ready", "--seconds", "90"],
        ["bash", "tools/hermes/start_trae_marking_account.sh", account, "start"],
    ]

    for cmd in commands:
        append_log(log_file, "recovery command: " + " ".join(cmd))
        code, stdout, stderr = run_cmd(cmd, timeout=180)
        steps.append({"cmd": cmd, "returncode": code, "stdout": stdout[-2000:], "stderr": stderr[-2000:]})
        if code != 0:
            return {"ok": False, "failed_step": steps[-1], "steps": steps}
    return {"ok": True, "steps": steps}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("account", choices=sorted(ACCOUNTS))
    parser.add_argument("--interval", type=int, default=int(os.environ.get("TRAE_WATCHDOG_INTERVAL", "60")))
    parser.add_argument("--timeout-seconds", type=int, default=int(os.environ.get("TRAE_WATCHDOG_TIMEOUT_SECONDS", "900")))
    parser.add_argument("--max-recoveries", type=int, default=int(os.environ.get("TRAE_WATCHDOG_MAX_RECOVERIES", "1")))
    parser.add_argument("--auto-recover", action="store_true", default=os.environ.get("TRAE_WATCHDOG_AUTO_RECOVER") == "1")
    args = parser.parse_args()

    account = args.account
    status_file = RUNTIME / f"hermes_{account}_watchdog_status.json"
    state_file = RUNTIME / f"hermes_{account}_watchdog_state.json"
    log_file = LOG_DIR / f"hermes_{account}_watchdog.log"

    RUNTIME.mkdir(parents=True, exist_ok=True)
    DIAGNOSTICS.mkdir(parents=True, exist_ok=True)
    LOG_DIR.mkdir(parents=True, exist_ok=True)

    state = load_json(state_file)
    last_signature = state.get("last_signature", "")
    last_progress_at = float(state.get("last_progress_at") or 0)
    recoveries = dict(state.get("recoveries") or {})

    append_log(log_file, f"watchdog started for {account}; auto_recover={args.auto_recover}")

    while True:
        observed_at = time.time()
        stats = account_stats(account)
        signature = progress_signature(stats, account)
        row = current_row(account)
        h_status = hermes_status(account)
        t_status = trae_status()
        probe = probe_diagnostics(account, row) if not row.get("done") else {}
        runtime_status = load_json(RUNTIME / f"hermes_{account}_status.json")
        hermes_started_at = parse_iso(runtime_status.get("updated_at") or runtime_status.get("started_at") or "")

        if not last_signature:
            last_signature = signature
        elif signature != last_signature:
            last_signature = signature
            last_progress_at = observed_at
        if not last_progress_at:
            last_progress_at = hermes_started_at
        elif h_status.get("running") and hermes_started_at > last_progress_at:
            last_progress_at = hermes_started_at

        seconds_without_progress = max(0, int(observed_at - last_progress_at))
        key = task_round_key(row)
        session_id_found = bool(probe.get("sessionId"))

        status_payload = {
            "account": account,
            "pid": os.getpid(),
            "updated_at": now_iso(),
            "auto_recover": args.auto_recover,
            "interval": args.interval,
            "timeout_seconds": args.timeout_seconds,
            "max_recoveries": args.max_recoveries,
            "progress_signature": signature,
            "seconds_without_progress": seconds_without_progress,
            "current_row": row,
            "hermes": h_status,
            "traeclaw": t_status,
            "latest_probe": {
                "ok": probe.get("ok"),
                "sessionIdPresent": session_id_found,
                "sessionIdSource": probe.get("sessionIdSource"),
                "dump_path": probe.get("dump_path"),
                "screenshotPath": probe.get("screenshotPath"),
                "target": probe.get("target"),
                "contentCount": (probe.get("diagnostics") or {}).get("contentCount"),
                "candidateCount": (probe.get("diagnostics") or {}).get("candidateCount"),
            },
            "recoveries": recoveries,
        }

        should_recover = (
            args.auto_recover
            and not row.get("done")
            and h_status.get("running")
            and not session_id_found
            and seconds_without_progress >= args.timeout_seconds
            and recoveries.get(key, 0) < args.max_recoveries
        )

        if should_recover:
            recoveries[key] = recoveries.get(key, 0) + 1
            append_log(log_file, f"stale row {account}/{key}; starting recovery #{recoveries[key]}")
            recovery = recover_current_row(account, row, log_file)
            status_payload["last_recovery"] = recovery
            append_log(log_file, f"recovery result for {account}/{key}: {json.dumps(recovery, ensure_ascii=False)[:2000]}")
            last_progress_at = time.time()

        state = {
            "last_signature": last_signature,
            "last_progress_at": last_progress_at,
            "recoveries": recoveries,
            "updated_at": now_iso(),
        }
        write_json(state_file, state)
        write_json(status_file, status_payload)

        if row.get("done") or not h_status.get("running"):
            append_log(log_file, f"watchdog exiting; row_done={row.get('done')}; hermes_running={h_status.get('running')}")
            return 0

        time.sleep(max(10, args.interval))


if __name__ == "__main__":
    raise SystemExit(main())
