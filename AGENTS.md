# OpenClaw-Trae Marking Project

This repository prepares and runs the Trae coding-agent satisfaction marking task bank. The agent's job is operational: prepare one clean Trae workspace per task, send the exact prompt from CSV to Trae, collect the real Trae Session ID, and write compliant marking rows. Do not solve the programming tasks yourself.

## Project Map

- `Doc/`: original customer project statement and FAQ.
- `out/trae_marking/account_X_rounds.csv`: immutable source task rows for each account.
- `out/trae_marking/account_X_submission_ready.csv`: progress ledger and final upload source.
- `out/trae_marking/seed_projects/`: lightweight seed repositories copied into run folders.
- `runs/account_X/T###/`: one Trae window/project directory per `task_id`.
- `scripts/trae_marking_ops.py`: deterministic helper for progress, validation, workdir preparation, and export.
- `tools/traeclaw/`: Windows TraeClaw startup and HTTP helper scripts.

## Fast Start

1. Prepare all missing run directories:
   `python3 scripts/trae_marking_ops.py prepare-workdirs`
2. Check progress:
   `python3 scripts/trae_marking_ops.py stats`
3. Get the next row for an account:
   `python3 scripts/trae_marking_ops.py next --account account_1`
4. Start Windows TraeClaw for the printed Windows project path:
   `powershell.exe -ExecutionPolicy Bypass -File tools/traeclaw/start-traeclaw-windows.ps1 -ProjectPath '<windows path>'`
5. Verify the bridge:
   `python3 tools/traeclaw/traeclaw_client.py status`
6. After each Trae reply, manually copy the real Trae Session ID from Trae and update `account_X_submission_ready.csv`.

## Execution Rules

- Single agent only. Do not launch subagents or split tasks across models.
- One `task_id` equals one Trae window. Do not mix unrelated tasks in one window.
- Same `task_id` rounds stay in the same window; after the task finishes, start a new window.
- Send `user_prompt` exactly as written in CSV.
- Continue/truncation rounds are real rows. The continue prompt format is `继续（上一轮完整 User Prompt：<上一轮原文>）`.
- Network/IDE failures that produce no valid Trae answer are retries, not submission rows.
- Never invent, reuse, or prefill Trae Session IDs.
- Keep `dissatisfaction_reason` empty for `满意`; for `不满意`, include a concrete `产物问题` or `过程问题`.

## Quality Gate

Run before export:

`python3 scripts/trae_marking_ops.py validate`

Export upload fields for one account:

`python3 scripts/trae_marking_ops.py export --account account_1 > out/trae_marking/account_1_upload.csv`

## Token-Saving Policy

Prefer scripts and short prompts over rereading long documents. Use `out/trae_marking/runbook.md` and `out/trae_marking/project_analysis.md` only when a rule is unclear. Use `out/trae_marking/openclaw_account_X_prompt.md` or `out/trae_marking/hermes_account_X_prompt.md` as the live agent prompt.
