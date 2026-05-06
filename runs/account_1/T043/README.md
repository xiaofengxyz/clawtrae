# MeridianOps Analytics Lab

技术栈：Python + Dash + Plotly + pandas

业务对象：履约 KPI、异常检测、预测补货、数据质量、实验指标

这是 Trae 标注任务的轻量项目基底。代码只保留常见目录、少量示例逻辑和若干未覆盖边界，
真实任务应由 Trae 根据 user prompt 在此基础上完成。

## 快速开始

1. 安装依赖：
   ```bash
   pip install -r requirements.txt
   ```

2. 配置环境变量：
   ```bash
   cp .env.example .env
   # 编辑 .env 文件，设置 DATA_DIR 和其他配置
   ```

3. 运行 smoke test：
   ```bash
   python smoke_test.py
   ```

## 多环境配置

项目支持多环境配置，通过 `ANALYTICS_ENV` 环境变量切换：

- `.env.development` - 开发环境
- `.env.staging` - 预发布环境  
- `.env.production` - 生产环境

配置文件加载优先级（从高到低）：
1. `.env.{env}.local`
2. `.env.{env}`
3. `.env.local`
4. `.env`
5. `.env.example`（兜底）

### 切换环境示例

```bash
# 使用预发布环境
ANALYTICS_ENV=staging python smoke_test.py

# 或者在代码中指定
from config import Config
config = Config(env="production")
```

## 配置项

| 配置项 | 说明 | 默认值 |
|--------|------|--------|
| `DATA_DIR` | 数据目录路径 | 必需 |
| `EVENTS_FILE` | 事件数据文件名 | `events.csv` |
| `LOG_LEVEL` | 日志级别 | `INFO` |

## 错误处理

- `ConfigError` - 配置相关错误（缺少必需配置、路径无效等）
- `DataLoadError` - 数据加载相关错误（文件不存在、格式错误等）

