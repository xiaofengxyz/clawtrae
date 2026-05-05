# Account 2 Programming Task Replan Progress

## Current Boundary

- Current date/time basis: 2026-05-05, Asia/Shanghai.
- Ledger: `out/trae_marking/account_2_submission_ready.csv`.
- Existing completed rows are protected: `T051`-`T053`, 9 rows total.
- First empty/actionable row before replan: `T054:round_1`.
- Interpretation used for the new requirement: replan account_2 future programming tasks from `T054` onward, because `T054` is the first unsubmitted row in the live ledger. The phrase "T022 and after" is treated as the user-side future-task marker; no already submitted Trae rows are overwritten.

## New Task Design

- Keep account_2 at exactly 150 prompt-response rows.
- Use variable rounds per `task_id`: 2 to 5 rows per task, not a uniform 3.
- Keep one `task_id` as one Trae window; same task rounds remain in the same window.
- Use 4 related company-style projects for future rows. Together with the already completed `T051` seed (`numpy-simulation`), the whole account_2 batch still uses no more than 5 project seeds:
  - `next-prisma-saas`: subscription, billing, usage, entitlements.
  - `fastapi-risk-engine`: risk rules, gray release, audit, async evaluation.
  - `react-finance-grid`: finance reconciliation front end.
  - `vue-inventory-admin`: inventory and fulfillment admin front end.
- Cover the customer task types: `Bug 修复`, `0-1 代码生成`, `Feature 迭代`, `代码理解`, `代码重构`, `工程化`, `代码测试`.
- Prefer frontend/server domains so the batch remains aligned with the customer preference for large frontend/server work.

## Execution Plan

1. Generate replacement rows for `T054`-`T100` only. **Done.**
2. Preserve real Trae fields for `T051`-`T053`: Session ID, completion, satisfaction, reasons, notes. **Done.**
3. Sync. **Done:**
   - `out/trae_marking/account_2_rounds.csv`
   - `out/trae_marking/account_2_submission_ready.csv`
   - account_2 slice inside `out/trae_marking/all_rounds.csv`
   - account_2 slice inside `out/trae_marking/all_rounds.jsonl`
   - account_2 entries inside `out/trae_marking/windows.csv`
4. Archive and recreate `runs/account_2/T054`-`runs/account_2/T100` from their new seeds. Do not touch `T051`-`T053`. **Done.**
5. Run. **Done:**
   - `python3 scripts/trae_marking_ops.py stats --account account_2`
   - `python3 scripts/trae_marking_ops.py validate --account account_2`
6. Update this file and `out/trae_marking/hermes_account_2_execution_status.md` with the final state. **In progress while execution continues.**

## Verification Snapshot

- Replanned range: `T054`-`T100`.
- Protected submitted rows: `T051`-`T053`, 9 rows.
- Account rows: 150 total; 9 filled; 141 empty/actionable.
- First actionable row after replan: `T054:round_1`.
- Account task IDs: `T051`-`T100`, 50 task windows.
- Round distribution by task: 14 tasks with 2 rounds, 26 tasks with 3 rounds, 6 tasks with 4 rounds, 4 tasks with 5 rounds.
- Future rows use 4 related project seeds:
  - `next-prisma-saas`: 35 rows.
  - `fastapi-risk-engine`: 33 rows.
  - `react-finance-grid`: 38 rows.
  - `vue-inventory-admin`: 35 rows.
- Including protected completed `T051`, account_2 uses 5 seeds total: `numpy-simulation`, `next-prisma-saas`, `fastapi-risk-engine`, `react-finance-grid`, `vue-inventory-admin`.
- Future task types cover `Bug 修复`, `0-1 代码生成`, `Feature 迭代`, `代码理解`, `代码重构`, `工程化`, `代码测试`.
- `python3 scripts/trae_marking_ops.py validate --account account_2` passes.
- Manual Session ID backlog is empty.

## Progress Log

- 2026-05-05 15:20 CST: Replan status checked. The replacement data and run directories are already in place for `T054`-`T100`; CSV/JSONL/window metadata are internally consistent, account_2 still has exactly 150 rows, and validation passes.
- 2026-05-05 15:20 CST: Next operational step is to continue account_2 execution from `T054:round_1`. TraeClaw was no longer reachable during recovery, so restart the fresh T054 TraeClaw window before sending the exact CSV prompt.
