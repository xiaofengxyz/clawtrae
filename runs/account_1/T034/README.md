# MeridianOps CLI Toolkit

技术栈：Python + Typer

业务对象：批量导入、事件回放、配置校验、日志脱敏、发布检查

这是 Trae 标注任务的轻量项目基底。代码只保留常见目录、少量示例逻辑和若干未覆盖边界，
真实任务应由 Trae 根据 user prompt 在此基础上完成。

## 快速开始

### 安装

```bash
pip install -e .
```

### 事件回放 CLI 使用说明

#### 1. 校验事件文件

```bash
# 使用样例文件进行校验
meridian-ops validate sample_events.json

# 或者直接使用 Python 运行
python -m src.cli validate sample_events.json
```

#### 2. 事件回放（Dry-Run 模式）

```bash
# 基本回放（默认 dry-run 模式）
meridian-ops replay sample_events.json

# 实际执行回放
meridian-ops replay sample_events.json --no-dry-run
```

#### 3. 时间范围筛选

```bash
# 指定开始时间
meridian-ops replay sample_events.json --start 2024-05-01T00:00:00Z

# 指定结束时间
meridian-ops replay sample_events.json --end 2024-05-02T23:59:59Z

# 同时指定开始和结束时间
meridian-ops replay sample_events.json --start 2024-05-01T00:00:00Z --end 2024-05-02T23:59:59Z
```

#### 4. 输出失败报告

```bash
# 回放并保存失败事件到文件
meridian-ops replay sample_events.json --report failed_events.json
```

### 开发与测试

```bash
# 快速测试（CI 可用）
pytest tests/ -v

# 带覆盖率的测试
pytest tests/ -v --cov=src --cov-report=term

# 开发模式安装（包含开发依赖）
pip install -e ".[dev]"
```

### 样例事件文件

项目包含 `sample_events.json`，包含 5 个样例事件用于测试：
- 用户注册 (user_signup)
- 用户登录 (user_login)
- 订单创建 (order_created)
- 支付接收 (payment_received)
- 用户登出 (user_logout)

