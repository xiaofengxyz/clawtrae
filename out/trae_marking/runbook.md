# 三账号执行 Runbook

1. 每台电脑登录一个 Trae/实现网账号。Trae CN 确认 PPE：
   `ai_assistant.request.env = ppe`，`ai_assistant.request.ppe = ppe_trae_seed_code_internal`。
2. 修改设置后 reload 窗口；Trae Agent 选择 Solo Coder，关闭 Auto，模型选择 `Seed-Code-Dogfooding`。
3. 每个账号只执行对应文件，提交记录不得混用：
   - 账号 1：`account_1_rounds.csv` + `openclaw_account_1_prompt.md`
   - 账号 2：`account_2_rounds.csv` + `openclaw_account_2_prompt.md`
   - 账号 3：`account_3_rounds.csv` + `openclaw_account_3_prompt.md`
4. 每个 `task_id` 建一个独立工作目录；非 0-1 任务先复制 `seed_project_path` 的轻量项目基底，0-1 任务保持空目录。
5. 每个 `task_id` 新建一个 Trae 窗口/会话。同一个 `task_id` 的 3 轮在同一窗口内完成；完成后立即开新窗口。
6. 每一轮 Trae 回复后，双击该轮 Agent 头像复制 Session ID，写回提交 CSV。
7. 截断/继续要单独成行：输出超长、异常结束、思考超限需要“继续”时，上一轮按不完整结果评分；继续轮的 prompt 填 `实际继续提示词（上一轮完整 User Prompt）`，同一窗口总轮次仍不得超过 5。
8. 任何工程网络失败不提交；重试同一 prompt。只有模型能力造成的中断才计入轮次。
9. 标注时按实际输出判断，不要预设满意。遇到明显 bug、伪代码、破坏原逻辑、测试不可运行、过程混乱，就标不满意并写具体原因。
10. 字段门禁：满意时不满意原因必须为空；不满意时原因必须包含“产物问题”或“过程问题”并说清具体点；产物有核心 bug 时不能标完成。
11. 每完成 10 条保存一次进度，并在 `operator_notes` 写已完成数、满意数、不满意数、未完成数，避免浏览器/IDE 崩溃导致返工。
