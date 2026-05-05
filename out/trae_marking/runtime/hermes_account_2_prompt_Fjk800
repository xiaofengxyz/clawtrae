使用 Hermes 执行账号 2 的 Trae 标注。单 Agent；不要启用 delegation、不要创建 worktree、不要让 Hermes 替 Trae 完成编程。

工作目录：`/Users/qiaowenyan/Documents/workplace/clawtrae`

执行：

1. 读 `AGENTS.md`。
2. `python3 scripts/trae_marking_ops.py prepare-workdirs --account account_2`
3. 循环执行 `python3 scripts/trae_marking_ops.py next --account account_2 --skip-manual-session-pending`。
4. 对 `next` 输出的 `start_traeclaw` 命令运行 TraeClaw。macOS 使用 `tools/traeclaw/start-traeclaw-macos.sh --project-path "<project_dir_wsl>"`；Windows/WSL 使用 `powershell.exe -ExecutionPolicy Bypass -File tools/traeclaw/start-traeclaw-windows.ps1 -ProjectPath "<project_dir_windows>"`。新 `task_id`、恢复重试、Trae 循环后重开时追加 fresh 参数（macOS: `--force-fresh`；Windows: `-ForceFresh`）；同一 `task_id` 的后续轮次复用原窗口。
5. 用 `python3 tools/traeclaw/traeclaw_client.py status` 确认 TraeClaw ready。
6. 每轮发送前运行 `python3 scripts/trae_marking_ops.py snapshot-task --account account_2 --task-id <task_id> --label round_<round_no>_before_send`。
7. 把 `prompt` 原文交给 Trae；优先用 `python3 tools/traeclaw/traeclaw_client.py send --prompt "<prompt>" --timeout 900`。注意：该命令返回里的 `sessionId`/UUID 只是 TraeClaw 内部会话 ID，不是 Trae Session ID，绝对不能写入 `trae_session_id`，也不能据此判断 Trae 已完成。
8. 等 Trae UI 中本轮 Agent 消息完整结束后，再运行 `node tools/traeclaw/trae_session_id_probe.js --copy-last --read-clipboard --dump-diagnostics out/trae_marking/session_probe_diagnostics/account_2_<task_id>_round_<round_no>.json` 获取真实 Session ID。真实 Trae Session ID 不是 UUID；通常包含 `Trae CN.T(...)` 或 `Trae IDE.T(...)`。若点错候选，可用 `--candidate-offset 1` 重试上一条候选；若诊断截图能清楚看到本轮 Agent 头像，也可用 `--click-point x,y` 按截图视口坐标重试。
   探针默认会等待 Trae UI 不再显示 `进行中`、`思考中` 或未完成计划进度；如果输出提示 UI 仍忙，不要写行、不要标手动待补，继续等待或按恢复规则处理。
9. 成功拿到 Session ID 后，用 `python3 scripts/trae_marking_ops.py mark-row ...` 写回本轮字段，不要手改 CSV。若 probe 输出 `sessionIdSource=dom_scan`，这是 Trae DevTools/CDP 严格正则 fallback，可写入，但建议在 `--notes` 说明来源。
10. 如果 Trae 已有真实有效回答但 Session ID 自动获取失败，运行 `mark-row --manual-session-pending ... --notes "需人工双击 <task_id>/round_<round_no> Agent 头像取 Session ID"`，再继续下一条；不要填假 Session ID。
11. 如果 Trae/IDE/网络失败导致没有有效模型回答，不写提交行；恢复快照 `restore-snapshot`，重开当前项目窗口，重试同一 prompt。
12. 如果 Trae 长时间循环、明显停不下来或 900 秒超时，主动关闭/重开 Trae 窗口，恢复本轮发送前快照，用 fresh 参数重试一次；仍失败则记录到 `out/trae_marking/hermes_account_2_execution_status.md` 并继续下一可执行行或等待人工处理。
13. 如果 `mark-row` 因 CSV 被 WPS/Excel 等 Windows 应用锁定而 PermissionError，立即停止并在 `out/trae_marking/hermes_execution_status.md` 写明锁定问题；不要生成“已完成”报告，不要跳到下一任务，不要手改 CSV。
14. 每完成一轮都更新 `out/trae_marking/hermes_account_2_execution_status.md`；每 10 条运行 `stats`，完成前运行 `validate`。

Trae 澄清/确认处理：

- Trae 问普通澄清问题时，Hermes 用 CSV 原始需求和现有项目做最小回答，不新增需求、不降低难度。
- Trae 要求确认采纳/应用其对当前工作区的改动时，可以确认；如果确认内容跨出当前 `task_id` 或要求外部凭证/人工资料，停止该轮并按实际情况标注。
- 继续/截断按 `runbook.md`，继续轮是真实提交行。

遇到截断/继续、满意度口径不清时，只读取 `out/trae_marking/runbook.md` 对应段落。

本次由守护脚本启动。继续循环直到没有可执行空行、TraeClaw/Trae 环境需要人工处理，或 Hermes 达到 max-turns。
每次循环都使用 next --skip-manual-session-pending；如果 Session ID 自动获取失败，但 Trae 已有真实有效回答，必须 mark-row --manual-session-pending 后继续下一条。
守护脚本会在 Hermes 单次会话结束后检查 CSV 进度；有进度就继续下一 cycle，没有进度就停止，避免空转消耗 token。
每完成一轮都更新 out/trae_marking/hermes_account_2_execution_status.md；不要启动 delegation、不要 worktree、不要替 Trae 解题。
