# account_1 Recovery Audit

Last updated: 2026-05-05 10:41:23 +0800

## Rules For This Recovery

- Do not delete prior Trae conversations.
- Do not run subagents or split this work across models.
- Do not solve programming tasks outside Trae.
- Treat a row as usable only when it has a real Trae Session ID copied from the Trae UI and a valid Trae answer for that round.
- If a retry/IDE failure produced no valid Trae answer, do not submit that failed attempt; restore the pre-round code snapshot and retry the same CSV prompt.
- `restore-snapshot` deletes and recreates the local `runs/account_1/T###` workdir from a saved filesystem snapshot. It does not by itself delete a Trae server conversation, but backend visibility can only be inferred from a real copied Trae Session ID.

## Plan

1. Inventory `account_1` rows `T001` through `T015` in `account_1_submission_ready.csv`.
2. Cross-check each filled row against local evidence: session-copy diagnostics, snapshots, run directory existence, and status notes.
3. Separate rows into: valid by local evidence, invalid and must be redone, or needs manual/backend confirmation.
4. If any row is invalid, redo only the invalid row/task scope under the original one-task-one-window rules.
5. Update this document and `hermes_execution_status.md` after each recovery/action so future resumes start from the right row.
6. Continue from the first empty actionable row only after the audit result is clear.

## Current Findings

- `stats` shows `account_1` has 44/150 filled rows; first empty actionable row is `T015:round_3`.
- `T001` round 2 and round 3 had earlier erroneous/interrupted attempts, but those rows were cleared and rerun. The current ledger has distinct real Trae Session IDs for `T001` rounds 1-3 and notes saying the final IDs were copied only after the current task card showed complete.
- The local deletion concern maps to filesystem restore/reset behavior, not proven Trae conversation deletion. Earlier `T001` workspace restore is recorded in `hermes_execution_status.md`; the current ledger row for `T001:round_1` still has the real Session ID copied from the Trae UI.
- `T015:round_2` is intentionally marked `未完成` / `不满意` with a real Session ID from the interrupted retry avatar. It is not an empty/missing row.
- `T015:round_3` was started and monitored before interruption. On resume, the top task card showed `任务完成 09:16`; the real current-round Session ID was copied from the current SOLO Coder avatar at `425,199` and written to the ledger.

## Audit Progress

- 2026-05-05 10:38 +0800: Inventory started. Read ledger, stats, run directories, snapshots, diagnostics, and recovery status notes.
- 2026-05-05 10:38 +0800: No destructive command run during audit.
- 2026-05-05 10:40 +0800: Ran `validate --account account_1`; result passed. Ran duplicate Session ID check for `T001`-`T015`; no duplicates, only `T015:round_3` was empty before recovery.
- 2026-05-05 10:41 +0800: Copied real Session ID `.1637592731231079:ea8f91a14e5f195dc1620e3baed174af_69f944fdfb4daa9f51099560.69f944fffb4daa9f51099562.69f944fe32d653df0bf41977:Trae CN.T(2026/5/5 09:16:47)` for `T015:round_3`, wrote row as `完成` / `满意`, and reran validation successfully.

## Provisional Classification

| Scope | Local Evidence | Classification |
| --- | --- | --- |
| T001 rounds 1-3 | Real Session IDs present; multiple diagnostics/snapshots; status notes show bad attempts were cleared and final attempts completed. | Usable by local evidence |
| T002-T014 rounds 1-3 | Real Session IDs present; diagnostics and snapshots exist; run dirs exist. | Usable by local evidence |
| T012 round 2 | Real Session ID present; intentionally `未完成` / `不满意` with concrete reason. | Usable as dissatisfied row |
| T015 round 1 | Real Session ID present; completed. | Usable by local evidence |
| T015 round 2 | Real Session ID present; intentionally `未完成` / `不满意` after stalled retry. | Usable as dissatisfied row |
| T015 round 3 | Real Session ID present after resume; UI top task card showed `任务完成`; diagnostics saved at `out/trae_marking/session_probe_diagnostics/account_1_T015_round_3_session_copy_425_199_retry.json`. | Usable by local evidence |

## Redo Decision

- No `T001`-`T015` row needs to be redone based on local evidence.
- The only invalid attempts found were abandoned retries before valid row submission; they are documented as recovery history, not upload rows.
- Continue from `T016:round_1`.
