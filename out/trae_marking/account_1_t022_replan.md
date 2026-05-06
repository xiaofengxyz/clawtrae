# account_1 T022+ Replan

Last updated: 2026-05-05 17:08 +0800

## Current Anchor

- `account_1` has 150 rows total.
- `T001` through `T022` and `T023/round_1` are already executed under the new plan: 68 rows filled.
- First empty actionable row: `T023:round_2`.
- Do not change filled Trae Session IDs or completed marking rows.

## New Requirement Handling

- Scope: rewrite planned programming tasks from `T022` through `T050` only.
- Total remaining rows: 87, so `account_1` still produces exactly 150 rows.
- Task count remains 29 windows: `T022` through `T050`.
- Per-task rounds are distributed from 2 to 5 rounds, not fixed at 3.
- All future tasks are framed as work for one company product suite, using no more than 5 related projects:
  - `meridian-admin-web`: React operations admin console.
  - `meridian-core-api`: FastAPI core operations API.
  - `meridian-partner-portal`: Next.js partner/customer portal.
  - `meridian-analytics-lab`: Dash/Plotly operations analytics.
  - `meridian-ops-cli`: Python Typer operations toolkit.

## Round Distribution

| Task range | Planned tasks | Planned rows |
| --- | ---: | ---: |
| T001-T021 | 21 completed tasks | 63 existing rows |
| T022-T050 | 29 replanned tasks | 87 remaining rows |
| account_1 total | 50 task IDs | 150 rows |

Distribution for `T022-T050`: 9 tasks with 2 rounds, 13 tasks with 3 rounds, 5 tasks with 4 rounds, and 2 tasks with 5 rounds.

## Execution Plan

1. Create or update the 5 MeridianOps seed project directories under `out/trae_marking/seed_projects/`.
2. Replace `T022-T050` rows in both `account_1_rounds.csv` and `account_1_submission_ready.csv`; preserve `T001-T021` exactly in the submission ledger.
3. Regenerate `all_rounds.csv`, `all_rounds.jsonl`, `windows.csv`, and `dataset_summary.md` from the account CSVs.
4. Archive/reset only `runs/account_1/T022` through `runs/account_1/T050` so the new task rows open clean project workdirs.
5. Run `stats`, `validate`, and a local shape check for row count, task count, round distribution, project count, and empty-row anchor.
6. Continue real Trae operation from the new `T022/round_1`; never invent or reuse Session IDs.

## Progress Log

- 2026-05-05 14:35 +0800: Replan started after `T021/round_3`; current stats show 63/150 rows filled and first empty row `T022:round_1`.
- 2026-05-05 15:43 +0800: Backed up account_1 and aggregate CSV/summary files under `out/trae_marking/replan_backups/20260505-154357/`.
- 2026-05-05 15:44 +0800: Created 5 MeridianOps seed projects and rewrote `T022-T050` in `account_1_rounds.csv` and `account_1_submission_ready.csv`.
- 2026-05-05 15:45 +0800: Regenerated `all_rounds.csv`, `all_rounds.jsonl`, `windows.csv`, and `dataset_summary.md`.
- 2026-05-05 15:47 +0800: `stats --account account_1` shows 63 filled / 87 empty and first empty `T022:round_1`; `validate --account account_1` passed.
- 2026-05-05 15:48 +0800: Initial archive reset hit a Windows directory lock on `runs/account_1/T022`; old T022 seed contents were still archived to `runs/_archived/account_1/T022_20260505-154813`.
- 2026-05-05 15:49 +0800: Copied the new `meridian-admin-web` seed into the locked but empty T022 directory; reset and archived/rebuilt `T023-T050` via `reset-task`.
- 2026-05-05 15:51 +0800: Final checks passed: `T022-T050` has 29 windows, 87 rows, 5 projects, and round distribution `{2: 9, 3: 13, 4: 5, 5: 2}`. Next executable row is `T022/round_1`.
- 2026-05-05 15:52 +0800: Executed `T022/round_1`; Trae produced changes for the dispatch kanban but `npm run typecheck` failed on missing React type declarations and strict TypeScript errors, so the row was marked `不满意`.
- 2026-05-05 16:19 +0800: Executed `T022/round_2`; Trae remained in early search/thinking progress, was manually stopped at 20%, and was marked `未完成 / 不满意` with the copied real Session ID. `validate --account account_1` passed; next executable row is `T022/round_3`.
- 2026-05-05 16:37 +0800: Executed `T022/round_3`; Trae completed a test-focused pass and real Session ID was copied from the current round avatar, but local `npm run typecheck` and `npm run test -- --run` failed, so the row was marked `完成 / 不满意`. `validate --account account_1` passed; next executable row is `T022/round_4`.
- 2026-05-05 16:48 +0800: Executed `T022/round_4`; Trae completed a small refactor of query keys, dispatch hooks, audit/error utilities, and `DispatchKanban`. Real Session ID was copied from the current round avatar at `425,219` with timestamp 16:38:07. Local `npm run typecheck` still failed on missing React type declarations and TS/test errors, and `npm run test -- --run` failed on missing `@rolldown/binding-linux-x64-gnu`, so the row was marked `完成 / 不满意`. `validate --account account_1` passed; next executable row is `T023/round_1`.
- 2026-05-05 17:08 +0800: Executed `T023/round_1` in a fresh `meridian-core-api` window; Trae fixed webhook idempotency, inventory lock rollback, and audit versioning in `app/services.py`, `app/main.py`, `tests/test_services.py`, plus `verify_fix.py`. Real Session ID was copied from the current round avatar at `425,259` with timestamp 16:49:57. Local `python3 -m pytest tests/test_services.py -v -s` passed with 15 tests, `python3 verify_fix.py` passed, and `py_compile` passed, so the row was marked `完成 / 满意`. `validate --account account_1` passed; next executable row is `T023/round_2` in the same window.
