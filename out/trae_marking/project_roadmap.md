# 项目功能与进度安排

## 项目功能

本项目用于批量完成 Trae 编程能力满意度标注。它已经生成 150 个窗口任务、450 条计划轮次，分给 3 个账号执行。每个任务会使用独立项目目录，Trae 在该目录中完成真实编程回答，执行 agent 只负责调度与标注记录。

## 能做什么

- 生成和保存三账号任务 CSV。
- 保存轻量 seed projects，覆盖前端、后端、全栈、游戏、3D、科学计算、桌面、数据可视化等场景。
- 为每个 task 创建 `runs/account_X/T###` 工作目录。
- 通过 TraeClaw 把本地 Trae 桌面端作为可调用工具。
- 跟踪提交进度、定位下一条未完成记录。
- 校验提交 CSV 的满意度/原因/Session ID 等质检风险。
- 导出实现网提交需要的 8 个字段。

## 怎么做

1. 执行 `python3 scripts/trae_marking_ops.py prepare-workdirs`。
2. 对每个账号使用对应短提示词：
   - OpenClaw：`openclaw_account_X_prompt.md`
   - Hermes：`hermes_account_X_prompt.md`
3. 每轮前用 `python3 scripts/trae_marking_ops.py next --account account_X` 获取任务。
4. 用 `tools/traeclaw/start-traeclaw-windows.ps1` 启动/切换 Windows TraeClaw。
5. 将 `user_prompt` 原文交给 Trae。
6. Trae 回复后复制真实 Session ID，按实际质量写入 `account_X_submission_ready.csv`。
7. 每 10 条运行 `stats`，提交前运行 `validate`。

## 进度安排

- 第 1 阶段：环境准备。完成 OpenClaw/Hermes/TraeClaw 配置、工作目录预生成、短 prompt 准备。
- 第 2 阶段：账号 1 跑 50 个窗口任务，实时落盘 150 条左右提交行。
- 第 3 阶段：账号 2 跑 50 个窗口任务。
- 第 4 阶段：账号 3 跑 50 个窗口任务。
- 第 5 阶段：三账号 CSV 统一质检，修正字段格式问题，导出上传表。

## 当前状态

- 任务总数：150 个窗口。
- 计划提交行：450 条。
- 当前提交 CSV 已存在，但 Session ID 尚未填写。
- Windows 侧 `traeclaw@0.3.0` 已安装。
- WSL 侧 `Hermes Agent v0.10.0` 已安装。
