# 模型配置说明

## OpenClaw

当前 OpenClaw 默认模型已从百炼 `aliyun-bailian/deepseek-v4-pro` 改为：

- Primary：`qwen-portal/coder-model`
- Fallbacks：
  1. `modelstudio/qwen3-coder-next`
  2. `modelstudio/qwen3-coder-plus`
  3. `modelstudio/kimi-k2.5`
  4. `modelstudio/glm-5`
  5. `modelstudio/MiniMax-M2.5`
  6. `aliyun-bailian/deepseek-v4-flash`
  7. `aliyun-bailian/qwen3.6-flash`
  8. `aliyun-bailian/qwen-coder-turbo-0919`

原因：百炼 `deepseek-v4-pro` 已无可用 token，默认继续使用会导致 OpenClaw 很快失败或消耗过快。现在把免费/低消耗入口放在最前，强模型只作为后备。

配置文件：`C:\Users\bibao\.openclaw\openclaw.json`

修改前已创建备份，文件名形如：`openclaw.json.bak.token-save-YYYYMMDD-HHMMSS`。

## Hermes

WSL 侧 Hermes 当前配置：

- Provider：`alibaba`
- Model：`deepseek-v4-flash`
- Fallback：`qwen3.6-flash`
- `agent.max_turns`：60
- `terminal.timeout`：900 秒
- `compression.threshold`：0.4
- `compression.target_ratio`：0.15
- CLI toolsets：`delegation` 已禁用，`moa` 已禁用，避免违反单 Agent 规则

配置文件：`/home/xiaofeng/.hermes/config.yaml`

说明：Hermes 官方 Windows 路径是 WSL2，不建议原生 Windows 安装。为调用 Trae，Windows 侧运行 TraeClaw；Hermes 在 WSL2 通过本地 HTTP/脚本访问 TraeClaw。
