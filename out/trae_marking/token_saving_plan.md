# 低 Token 执行方案

## 结论

- 不再把完整长规则每次塞给 OpenClaw/Hermes。
- OpenClaw 默认模型从百炼 `deepseek-v4-pro` 切到免费/低消耗入口；百炼强模型只作为人工需要时的后备。
- Hermes 不建议原生装 Windows；官方支持路径是 WSL2。为了调用 Windows Trae，Windows 侧运行 TraeClaw 网关，WSL 侧 Hermes 通过 HTTP/脚本调用。
- TraeClaw 已安装在 Windows 侧：`C:\Users\bibao\AppData\Roaming\npm\node_modules\traeclaw`。

## 已前置给脚本的工作

- `scripts/trae_marking_ops.py prepare-workdirs`：提前创建 `runs/account_X/T###`，并复制 seed project。
- `scripts/trae_marking_ops.py next`：直接输出下一条空 Session ID 任务、Windows 路径和原始 prompt。
- `scripts/trae_marking_ops.py stats`：统计进度，不需要 agent 扫 CSV。
- `scripts/trae_marking_ops.py validate`：提交前质检字段一致性。
- `tools/traeclaw/start-traeclaw-windows.ps1`：Windows 侧启动 TraeClaw/Trae。
- `tools/traeclaw/traeclaw_client.py`：从 WSL/Hermes 检查 TraeClaw 状态、创建新 chat、发送 prompt。

## OpenClaw 使用方式

用短版 `openclaw_account_X_prompt.md`，不要再粘贴完整项目说明。OpenClaw 只做：

1. 跑 `next` 找下一条。
2. 确认/启动 TraeClaw。
3. 把 CSV 原文发给 Trae。
4. 等 Trae 完成后记录真实 Session ID 和标注字段。
5. 每 10 条跑一次 `stats` 并更新 `operator_notes`。

## Hermes 使用方式

Hermes 运行在 WSL2，使用本项目的 `hermes_account_X_prompt.md`。Hermes 本体不用进 Windows；Windows 只需要 TraeClaw 与 Trae 桌面端。

推荐模型策略：

- 首选：GitHub Copilot provider 或 Qwen OAuth/Portal 等不消耗百炼额度的通道。
- 备选：Alibaba/ModelStudio coding models。
- 避免默认继续用百炼 `deepseek-v4-pro`。

## 仍必须人工确认的点

- Trae CN 设置 PPE、Solo Coder、关闭 Auto、模型 `Seed-Code-Dogfooding`。
- 每轮 Trae Session ID 必须从 Trae UI 真实复制。
- 满意/不满意必须基于 Trae 实际输出，不能为比例造假。
