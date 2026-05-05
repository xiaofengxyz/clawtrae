# TraeClaw 配置说明

## 当前安装

- Windows npm 全局包：`traeclaw@0.3.0`
- 安装目录：`C:\Users\bibao\AppData\Roaming\npm\node_modules\traeclaw`
- Runtime：`C:\Users\bibao\AppData\Roaming\npm\node_modules\traeclaw\runtime\traeapi`
- 默认网关：`http://127.0.0.1:8787`

## 启动

从 WSL 项目目录运行：

`powershell.exe -ExecutionPolicy Bypass -File tools/traeclaw/start-traeclaw-windows.ps1 -ProjectPath "D:\workplace\openclaw-trae\runs\account_1\T001"`

检查状态：

`python3 tools/traeclaw/traeclaw_client.py status`

## 已知现象

Trae CN 可能打印 `bad option: --remote-debugging-port=...` 或 `bad option: --user-data-dir=...`，但 TraeClaw quickstart 会尝试切到隔离 Trae 窗口并探测 `9333` 调试端口。只要 `/ready` 成功，就可以继续。

## OpenClaw 插件配置

OpenClaw 已加入 `trae-ide` 插件配置，并放行工具：

- `trae_status`
- `trae_new_chat`
- `trae_delegate`
- `trae_open_project`
- `trae_switch_mode`

如果 OpenClaw Gateway 已经运行，重启 Gateway 后配置才会生效。
