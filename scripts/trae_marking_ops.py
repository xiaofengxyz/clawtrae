#!/usr/bin/env python3
"""Deterministic helpers for the Trae satisfaction-marking project.

The goal is to keep OpenClaw/Hermes prompts short: let scripts handle file
bookkeeping, progress lookup, run directory preparation, and CSV sanity checks.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import platform
import shutil
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path
from typing import Iterable


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "out" / "trae_marking"
RUNS = ROOT / "runs"
ACCOUNTS = ("account_1", "account_2", "account_3")
MANUAL_SESSION_PENDING_TOKEN = "[manual_session_pending]"
MANUAL_SESSION_RESOLVED_TOKEN = "[manual_session_resolved]"
MANUAL_SESSION_PENDING_LOG = OUT / "manual_session_pending.csv"
SNAPSHOT_ROOT = RUNS / "_snapshots"
SNAPSHOT_IGNORE_NAMES = {
    ".git",
    ".next",
    ".turbo",
    ".venv",
    "__pycache__",
    "build",
    "coverage",
    "dist",
    "node_modules",
    ".pytest_cache",
}


def read_rows(path: Path) -> list[dict[str, str]]:
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def write_rows(path: Path, rows: Iterable[dict[str, str]], fieldnames: list[str]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def rounds_path(account: str) -> Path:
    return OUT / f"{account}_rounds.csv"


def submission_path(account: str) -> Path:
    return OUT / f"{account}_submission_ready.csv"


def normalize_account(value: str) -> str:
    account = value.strip()
    if account not in ACCOUNTS:
        raise SystemExit(f"Unknown account: {account}. Expected one of: {', '.join(ACCOUNTS)}")
    return account


def wsl_to_windows_path(path: Path) -> str:
    resolved = path.resolve()
    parts = resolved.parts
    if len(parts) >= 3 and parts[0] == "/" and parts[1] == "mnt" and len(parts[2]) == 1:
        drive = parts[2].upper()
        rest = "\\".join(parts[3:])
        return f"{drive}:\\{rest}" if rest else f"{drive}:\\"
    return str(resolved)


def grouped_by_task(rows: list[dict[str, str]]) -> dict[str, list[dict[str, str]]]:
    tasks: dict[str, list[dict[str, str]]] = defaultdict(list)
    for row in rows:
        tasks[row["task_id"]].append(row)
    return dict(tasks)


def now_stamp() -> str:
    return datetime.now().strftime("%Y%m%d-%H%M%S")


def now_iso() -> str:
    return datetime.now().isoformat(timespec="seconds")


def sorted_task_rows(task_rows: list[dict[str, str]]) -> list[dict[str, str]]:
    return sorted(task_rows, key=lambda r: int(r["round_no"]))


def find_task_rows(account: str, task_id: str) -> list[dict[str, str]]:
    task_id = task_id.strip()
    tasks = grouped_by_task(read_rows(rounds_path(account)))
    if task_id not in tasks:
        raise SystemExit(f"Unknown task_id for {account}: {task_id}")
    return sorted_task_rows(tasks[task_id])


def append_note(existing: str, note: str) -> str:
    note = note.strip()
    if not note:
        return existing or ""
    existing = (existing or "").strip()
    if not existing:
        return note
    return f"{existing} | {note}"


def is_manual_session_pending(row: dict[str, str]) -> bool:
    return not (row.get("trae_session_id") or "").strip() and MANUAL_SESSION_PENDING_TOKEN in (row.get("operator_notes") or "")


def materialize_task_workdir(account: str, task_id: str, task_rows: list[dict[str, str]]) -> dict[str, object]:
    first = sorted_task_rows(task_rows)[0]
    target = RUNS / account / task_id
    target.mkdir(parents=True, exist_ok=True)
    copied_seed = False
    if first.get("task_type") != "0-1 代码生成":
        seed = ROOT / first["seed_project_path"]
        if not seed.exists():
            raise SystemExit(f"Seed project missing for {account}/{task_id}: {seed}")
        shutil.copytree(seed, target, dirs_exist_ok=True)
        copied_seed = True
    return {
        "account": account,
        "task_id": task_id,
        "project_dir_wsl": str(target),
        "project_dir_windows": wsl_to_windows_path(target),
        "copied_seed": copied_seed,
        "task_type": first.get("task_type", ""),
        "seed_project_path": first.get("seed_project_path", ""),
    }


def ignore_snapshot_names(_dir: str, names: list[str]) -> set[str]:
    return {name for name in names if name in SNAPSHOT_IGNORE_NAMES or name.endswith(".pyc")}


def snapshot_task_workdir(account: str, task_id: str, label: str = "") -> dict[str, object]:
    find_task_rows(account, task_id)
    source = RUNS / account / task_id
    if not source.exists():
        raise SystemExit(f"Task workdir does not exist: {source}")
    safe_label = "".join(ch if ch.isalnum() or ch in {"-", "_"} else "_" for ch in (label.strip() or "snapshot"))
    target = SNAPSHOT_ROOT / account / f"{task_id}_{now_stamp()}_{safe_label}"
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(source, target, ignore=ignore_snapshot_names)
    latest = SNAPSHOT_ROOT / account / f"{task_id}_LATEST"
    latest.parent.mkdir(parents=True, exist_ok=True)
    latest.write_text(str(target) + "\n", encoding="utf-8")
    return {
        "snapshot": True,
        "account": account,
        "task_id": task_id,
        "source": str(source),
        "snapshot_dir": str(target),
        "latest_pointer": str(latest),
        "ignored_names": sorted(SNAPSHOT_IGNORE_NAMES),
    }


def restore_task_snapshot(account: str, task_id: str, snapshot_dir: str = "") -> dict[str, object]:
    find_task_rows(account, task_id)
    if snapshot_dir:
        snapshot = Path(snapshot_dir)
    else:
        latest = SNAPSHOT_ROOT / account / f"{task_id}_LATEST"
        if not latest.exists():
            raise SystemExit(f"No latest snapshot pointer found: {latest}")
        snapshot = Path(latest.read_text(encoding="utf-8").strip())
    if not snapshot.exists():
        raise SystemExit(f"Snapshot does not exist: {snapshot}")
    target = RUNS / account / task_id
    if target.exists():
        shutil.rmtree(target)
    shutil.copytree(snapshot, target)
    return {
        "restored": True,
        "account": account,
        "task_id": task_id,
        "snapshot_dir": str(snapshot),
        "project_dir_wsl": str(target),
        "project_dir_windows": wsl_to_windows_path(target),
    }


def ensure_submission_file(account: str) -> Path:
    src = rounds_path(account)
    dst = submission_path(account)
    if dst.exists():
        return dst
    rows = read_rows(src)
    fieldnames = list(rows[0].keys()) if rows else []
    write_rows(dst, rows, fieldnames)
    return dst


def prepare_workdirs(accounts: Iterable[str], force: bool = False) -> dict[str, object]:
    summary: dict[str, object] = {"accounts": {}, "created": 0, "copied": 0, "skipped_existing": 0}
    for account in accounts:
        rows = read_rows(rounds_path(account))
        account_summary = {"tasks": 0, "created": 0, "copied": 0, "skipped_existing": 0}
        for task_id, task_rows in grouped_by_task(rows).items():
            first = sorted_task_rows(task_rows)[0]
            target = RUNS / account / task_id
            existed_nonempty = target.exists() and any(target.iterdir())
            if existed_nonempty and not force:
                account_summary["skipped_existing"] += 1
                summary["skipped_existing"] = int(summary["skipped_existing"]) + 1
                continue

            if force and target.exists():
                shutil.rmtree(target)
            target.mkdir(parents=True, exist_ok=True)
            account_summary["created"] += 1
            summary["created"] = int(summary["created"]) + 1

            if first.get("task_type") != "0-1 代码生成":
                seed = ROOT / first["seed_project_path"]
                if not seed.exists():
                    raise SystemExit(f"Seed project missing for {account}/{task_id}: {seed}")
                shutil.copytree(seed, target, dirs_exist_ok=True)
                account_summary["copied"] += 1
                summary["copied"] = int(summary["copied"]) + 1

        account_summary["tasks"] = len(grouped_by_task(rows))
        summary["accounts"][account] = account_summary

    manifest = RUNS / "prepare_manifest.json"
    manifest.parent.mkdir(parents=True, exist_ok=True)
    manifest.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return summary


def reset_task_workdir(account: str, task_id: str, archive: bool = True) -> dict[str, object]:
    task_rows = find_task_rows(account, task_id)
    target = RUNS / account / task_id
    archived_to: Path | None = None
    existed_nonempty = target.exists() and any(target.iterdir())
    if existed_nonempty:
        if archive:
            archive_root = RUNS / "_archived" / account
            archive_root.mkdir(parents=True, exist_ok=True)
            archived_to = archive_root / f"{task_id}_{now_stamp()}"
            shutil.move(str(target), str(archived_to))
        else:
            shutil.rmtree(target)
    result = materialize_task_workdir(account, task_id, task_rows)
    result.update(
        {
            "reset": True,
            "existed_nonempty": existed_nonempty,
            "archived_to": None if archived_to is None else str(archived_to),
        }
    )
    return result


def first_empty_row(account: str, skip_manual_session_pending: bool = False) -> dict[str, str] | None:
    path = ensure_submission_file(account)
    for row in read_rows(path):
        if (row.get("trae_session_id") or "").strip():
            continue
        if skip_manual_session_pending and is_manual_session_pending(row):
            continue
        return row
    return None


def stats(accounts: Iterable[str]) -> dict[str, object]:
    result: dict[str, object] = {"accounts": {}, "total": Counter()}
    total: Counter[str] = Counter()
    for account in accounts:
        path = ensure_submission_file(account)
        rows = read_rows(path)
        account_counter: Counter[str] = Counter()
        account_counter["rows"] = len(rows)
        for row in rows:
            if (row.get("trae_session_id") or "").strip():
                account_counter["filled"] += 1
            else:
                account_counter["empty"] += 1
                if is_manual_session_pending(row):
                    account_counter["manual_session_pending"] += 1
            if row.get("product_process_satisfaction"):
                account_counter[row["product_process_satisfaction"]] += 1
            if row.get("task_completed"):
                account_counter[row["task_completed"]] += 1
        total.update(account_counter)
        next_row = first_empty_row(account)
        next_actionable_row = first_empty_row(account, skip_manual_session_pending=True)
        result["accounts"][account] = {
            **dict(account_counter),
            "first_empty": None if next_row is None else f"{next_row['task_id']}:round_{next_row['round_no']}",
            "first_actionable_empty": None
            if next_actionable_row is None
            else f"{next_actionable_row['task_id']}:round_{next_actionable_row['round_no']}",
        }
    result["total"] = dict(total)
    return result


def validate(accounts: Iterable[str]) -> dict[str, object]:
    issues: list[str] = []
    seen_sessions: dict[str, str] = {}
    for account in accounts:
        rows = read_rows(ensure_submission_file(account))
        by_task = grouped_by_task(rows)
        for task_id, task_rows in by_task.items():
            if len(task_rows) > 5:
                issues.append(f"{account}/{task_id}: more than 5 submitted/planned rows")
        for idx, row in enumerate(rows, start=2):
            label = f"{account}:{row.get('task_id')}:{row.get('round_no')} csv_line_{idx}"
            sid = (row.get("trae_session_id") or "").strip()
            if sid:
                if sid in seen_sessions:
                    issues.append(f"{label}: duplicate Trae Session ID also seen at {seen_sessions[sid]}")
                seen_sessions[sid] = label
            completed = row.get("task_completed", "")
            satisfied = row.get("product_process_satisfaction", "")
            reason = (row.get("dissatisfaction_reason") or "").strip()
            if satisfied == "满意" and reason:
                issues.append(f"{label}: satisfied row has dissatisfaction_reason")
            if satisfied == "不满意" and not reason:
                issues.append(f"{label}: dissatisfied row lacks dissatisfaction_reason")
            if reason and not ("产物问题" in reason or "过程问题" in reason):
                issues.append(f"{label}: reason lacks 产物问题/过程问题")
            if completed == "完成" and ("无法运行" in reason or "核心" in reason and "bug" in reason.lower()):
                issues.append(f"{label}: completed conflicts with severe product issue reason")
    return {"ok": not issues, "issues": issues}


def print_next(account: str, skip_manual_session_pending: bool = False) -> None:
    row = first_empty_row(account, skip_manual_session_pending=skip_manual_session_pending)
    if row is None:
        print(json.dumps({"account": account, "done": True}, ensure_ascii=False, indent=2))
        return
    project_dir = RUNS / account / row["task_id"]
    start_traeclaw = (
        "powershell.exe -ExecutionPolicy Bypass -File "
        "tools/traeclaw/start-traeclaw-windows.ps1 "
        f"-ProjectPath '{wsl_to_windows_path(project_dir)}'"
    )
    if platform.system() == "Darwin":
        start_traeclaw = (
            "tools/traeclaw/start-traeclaw-macos.sh "
            f"--project-path '{project_dir}'"
        )
    payload = {
        "account": account,
        "done": False,
        "task_id": row["task_id"],
        "round_no": row["round_no"],
        "window_no": row["window_no"],
        "project_seed": row["project_seed"],
        "project_dir_wsl": str(project_dir),
        "project_dir_windows": wsl_to_windows_path(project_dir),
        "task_type": row["task_type"],
        "business_domain": row["business_domain"],
        "modification_scope": row["modification_scope"],
        "difficulty": row["difficulty"],
        "prompt": row["user_prompt"],
        "submission_csv": str(submission_path(account)),
        "copy_session_id": "node tools/traeclaw/trae_session_id_probe.js --copy-last --read-clipboard",
        "mark_row_help": (
            "python3 scripts/trae_marking_ops.py mark-row "
            f"--account {account} --task-id {row['task_id']} --round-no {row['round_no']} "
            "--session-id '<real Trae Session ID>' --task-completed '<完成|未完成>' "
            "--satisfaction '<满意|不满意>' --reason '<不满意原因或空>'"
        ),
        "manual_session_pending_help": (
            "Operator-only after a valid Trae answer exists: "
            "TRAE_ALLOW_MANUAL_PENDING=1 python3 scripts/trae_marking_ops.py mark-row "
            f"--account {account} --task-id {row['task_id']} --round-no {row['round_no']} "
            "--manual-session-pending --task-completed '<完成|未完成>' "
            "--satisfaction '<满意|不满意>' --reason '<不满意原因或空>' "
            "--notes '<why Session ID needs manual copy>'"
        ),
        "start_traeclaw": start_traeclaw,
    }
    print(json.dumps(payload, ensure_ascii=False, indent=2))


def write_manual_session_pending_log(row: dict[str, str], note: str) -> None:
    fieldnames = [
        "timestamp",
        "account",
        "task_id",
        "round_no",
        "window_no",
        "project_dir_wsl",
        "project_dir_windows",
        "prompt_preview",
        "note",
    ]
    exists = MANUAL_SESSION_PENDING_LOG.exists()
    with MANUAL_SESSION_PENDING_LOG.open("a", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        if not exists:
            writer.writeheader()
        project_dir = RUNS / row["account"] / row["task_id"]
        writer.writerow(
            {
                "timestamp": now_iso(),
                "account": row["account"],
                "task_id": row["task_id"],
                "round_no": row["round_no"],
                "window_no": row["window_no"],
                "project_dir_wsl": str(project_dir),
                "project_dir_windows": wsl_to_windows_path(project_dir),
                "prompt_preview": row.get("user_prompt", "")[:120],
                "note": note,
            }
        )


def update_submission_row(
    account: str,
    task_id: str,
    round_no: str,
    session_id: str = "",
    task_completed: str = "",
    satisfaction: str = "",
    reason: str = "",
    notes: str = "",
    manual_session_pending: bool = False,
) -> dict[str, object]:
    path = ensure_submission_file(account)
    rows = read_rows(path)
    fieldnames = list(rows[0].keys()) if rows else []
    target: dict[str, str] | None = None
    for row in rows:
        if row.get("task_id") == task_id and row.get("round_no") == str(round_no):
            target = row
            break
    if target is None:
        raise SystemExit(f"Row not found: {account}/{task_id}/round_{round_no}")

    session_id = session_id.strip()
    if manual_session_pending and session_id:
        raise SystemExit("--manual-session-pending cannot be combined with --session-id")
    if manual_session_pending and os.environ.get("TRAE_ALLOW_MANUAL_PENDING") != "1":
        raise SystemExit(
            "--manual-session-pending is operator-gated. Set TRAE_ALLOW_MANUAL_PENDING=1 only after verifying a valid Trae answer exists."
        )
    if not manual_session_pending and not session_id and not (target.get("trae_session_id") or "").strip():
        raise SystemExit("Missing --session-id. Use --manual-session-pending only when real Trae answer exists but Session ID needs manual copy.")
    if task_completed and task_completed not in {"完成", "未完成"}:
        raise SystemExit("--task-completed must be 完成 or 未完成")
    if satisfaction and satisfaction not in {"满意", "不满意"}:
        raise SystemExit("--satisfaction must be 满意 or 不满意")
    if satisfaction == "满意" and reason.strip():
        raise SystemExit("dissatisfaction_reason must be empty when satisfaction is 满意")
    if satisfaction == "不满意" and not reason.strip():
        raise SystemExit("dissatisfaction_reason is required when satisfaction is 不满意")
    if reason.strip() and "产物问题" not in reason and "过程问题" not in reason:
        raise SystemExit("dissatisfaction_reason must include 产物问题 or 过程问题")

    if session_id:
        target["trae_session_id"] = session_id
        target["operator_notes"] = (target.get("operator_notes") or "").replace(MANUAL_SESSION_PENDING_TOKEN, MANUAL_SESSION_RESOLVED_TOKEN)
    if manual_session_pending:
        target["trae_session_id"] = ""
    if task_completed:
        target["task_completed"] = task_completed
    if satisfaction:
        target["product_process_satisfaction"] = satisfaction
    if reason or satisfaction == "满意":
        target["dissatisfaction_reason"] = reason.strip()

    note_to_add = notes.strip()
    if manual_session_pending:
        note_to_add = append_note(note_to_add, f"{MANUAL_SESSION_PENDING_TOKEN} {now_iso()}")
    if note_to_add:
        target["operator_notes"] = append_note(target.get("operator_notes", ""), note_to_add)
    if manual_session_pending:
        write_manual_session_pending_log(target, note_to_add)

    write_rows(path, rows, fieldnames)
    return {
        "updated": True,
        "account": account,
        "task_id": task_id,
        "round_no": str(round_no),
        "manual_session_pending": manual_session_pending,
        "session_id_present": bool((target.get("trae_session_id") or "").strip()),
        "submission_csv": str(path),
    }


def reset_submission_row(account: str, task_id: str, round_no: str, notes: str = "") -> dict[str, object]:
    path = ensure_submission_file(account)
    rows = read_rows(path)
    fieldnames = list(rows[0].keys()) if rows else []
    target: dict[str, str] | None = None
    for row in rows:
        if row.get("task_id") == task_id and row.get("round_no") == str(round_no):
            target = row
            break
    if target is None:
        raise SystemExit(f"Row not found: {account}/{task_id}/round_{round_no}")

    target["trae_session_id"] = ""
    target["task_completed"] = ""
    target["product_process_satisfaction"] = ""
    target["dissatisfaction_reason"] = ""
    target["operator_notes"] = append_note(target.get("operator_notes", ""), notes.strip()) if notes.strip() else ""
    write_rows(path, rows, fieldnames)
    return {
        "reset": True,
        "account": account,
        "task_id": task_id,
        "round_no": str(round_no),
        "submission_csv": str(path),
    }


def print_manual_pending(accounts: Iterable[str]) -> None:
    pending: list[dict[str, str]] = []
    for account in accounts:
        for row in read_rows(ensure_submission_file(account)):
            if is_manual_session_pending(row):
                project_dir = RUNS / account / row["task_id"]
                pending.append(
                    {
                        "account": account,
                        "task_id": row["task_id"],
                        "round_no": row["round_no"],
                        "window_no": row["window_no"],
                        "project_dir_wsl": str(project_dir),
                        "project_dir_windows": wsl_to_windows_path(project_dir),
                        "operator_notes": row.get("operator_notes", ""),
                    }
                )
    print(json.dumps({"pending": pending, "count": len(pending)}, ensure_ascii=False, indent=2))


def export_submission(account: str) -> None:
    wanted = [
        "trae_session_id",
        "user_prompt",
        "task_type",
        "business_domain",
        "modification_scope",
        "task_completed",
        "product_process_satisfaction",
        "dissatisfaction_reason",
    ]
    rows = read_rows(ensure_submission_file(account))
    writer = csv.writer(__import__("sys").stdout)
    writer.writerow(
        [
            "Trae Session ID",
            "User Prompt",
            "任务类型",
            "业务领域",
            "修改范围",
            "任务是否完成",
            "产物及过程是否满意",
            "不满意原因",
        ]
    )
    for row in rows:
        writer.writerow([row.get(key, "") for key in wanted])


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_prepare = sub.add_parser("prepare-workdirs", help="Create runs/account_X/task_id directories and copy seeds.")
    p_prepare.add_argument("--account", choices=ACCOUNTS, action="append", help="Limit to one or more accounts.")
    p_prepare.add_argument("--force", action="store_true", help="Delete and recreate existing task directories.")

    p_next = sub.add_parser("next", help="Print the first row whose Trae Session ID is empty.")
    p_next.add_argument("--account", required=True, choices=ACCOUNTS)
    p_next.add_argument(
        "--skip-manual-session-pending",
        action="store_true",
        help="Skip rows that have a real Trae result but still need manual Session ID copy.",
    )

    p_reset = sub.add_parser("reset-task", help="Archive/delete and recreate one task workdir from its seed project.")
    p_reset.add_argument("--account", required=True, choices=ACCOUNTS)
    p_reset.add_argument("--task-id", required=True)
    p_reset.add_argument("--no-archive", action="store_true", help="Delete existing workdir instead of moving it to runs/_archived.")

    p_snapshot = sub.add_parser("snapshot-task", help="Create a lightweight source snapshot for retry/recovery.")
    p_snapshot.add_argument("--account", required=True, choices=ACCOUNTS)
    p_snapshot.add_argument("--task-id", required=True)
    p_snapshot.add_argument("--label", default="")

    p_restore = sub.add_parser("restore-snapshot", help="Restore a task workdir from a snapshot created by snapshot-task.")
    p_restore.add_argument("--account", required=True, choices=ACCOUNTS)
    p_restore.add_argument("--task-id", required=True)
    p_restore.add_argument("--snapshot-dir", default="", help="Snapshot path. If omitted, restore the latest snapshot for this task.")

    p_mark = sub.add_parser("mark-row", help="Safely update one submission row after a real Trae reply.")
    p_mark.add_argument("--account", required=True, choices=ACCOUNTS)
    p_mark.add_argument("--task-id", required=True)
    p_mark.add_argument("--round-no", required=True)
    p_mark.add_argument("--session-id", default="")
    p_mark.add_argument("--task-completed", default="", choices=["", "完成", "未完成"])
    p_mark.add_argument("--satisfaction", default="", choices=["", "满意", "不满意"])
    p_mark.add_argument("--reason", default="")
    p_mark.add_argument("--notes", default="")
    p_mark.add_argument(
        "--manual-session-pending",
        action="store_true",
        help="Leave trae_session_id empty and log the row for manual Session ID copy; use only after a valid Trae answer exists.",
    )

    p_reset_row = sub.add_parser("reset-row", help="Clear one erroneous submission row so it can be retried safely.")
    p_reset_row.add_argument("--account", required=True, choices=ACCOUNTS)
    p_reset_row.add_argument("--task-id", required=True)
    p_reset_row.add_argument("--round-no", required=True)
    p_reset_row.add_argument("--notes", default="")

    p_manual = sub.add_parser("manual-pending", help="List rows whose real Trae Session ID still needs manual copy.")
    p_manual.add_argument("--account", choices=ACCOUNTS, action="append")

    p_stats = sub.add_parser("stats", help="Print progress summary.")
    p_stats.add_argument("--account", choices=ACCOUNTS, action="append")

    p_validate = sub.add_parser("validate", help="Run CSV quality sanity checks.")
    p_validate.add_argument("--account", choices=ACCOUNTS, action="append")

    p_export = sub.add_parser("export", help="Export the eight submission fields for tasks.shixiann.com.")
    p_export.add_argument("--account", required=True, choices=ACCOUNTS)

    args = parser.parse_args()
    accounts = tuple(args.account) if getattr(args, "account", None) else ACCOUNTS

    if args.cmd == "prepare-workdirs":
        print(json.dumps(prepare_workdirs(accounts, force=args.force), ensure_ascii=False, indent=2))
    elif args.cmd == "next":
        print_next(normalize_account(args.account), skip_manual_session_pending=args.skip_manual_session_pending)
    elif args.cmd == "reset-task":
        print(json.dumps(reset_task_workdir(normalize_account(args.account), args.task_id, archive=not args.no_archive), ensure_ascii=False, indent=2))
    elif args.cmd == "snapshot-task":
        print(json.dumps(snapshot_task_workdir(normalize_account(args.account), args.task_id, label=args.label), ensure_ascii=False, indent=2))
    elif args.cmd == "restore-snapshot":
        print(
            json.dumps(
                restore_task_snapshot(normalize_account(args.account), args.task_id, snapshot_dir=args.snapshot_dir),
                ensure_ascii=False,
                indent=2,
            )
        )
    elif args.cmd == "mark-row":
        print(
            json.dumps(
                update_submission_row(
                    normalize_account(args.account),
                    args.task_id,
                    args.round_no,
                    session_id=args.session_id,
                    task_completed=args.task_completed,
                    satisfaction=args.satisfaction,
                    reason=args.reason,
                    notes=args.notes,
                    manual_session_pending=args.manual_session_pending,
                ),
                ensure_ascii=False,
                indent=2,
            )
        )
    elif args.cmd == "reset-row":
        print(
            json.dumps(
                reset_submission_row(
                    normalize_account(args.account),
                    args.task_id,
                    args.round_no,
                    notes=args.notes,
                ),
                ensure_ascii=False,
                indent=2,
            )
        )
    elif args.cmd == "manual-pending":
        print_manual_pending(accounts)
    elif args.cmd == "stats":
        print(json.dumps(stats(accounts), ensure_ascii=False, indent=2))
    elif args.cmd == "validate":
        print(json.dumps(validate(accounts), ensure_ascii=False, indent=2))
    elif args.cmd == "export":
        export_submission(normalize_account(args.account))


if __name__ == "__main__":
    main()
