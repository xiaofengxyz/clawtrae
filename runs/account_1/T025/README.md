# MeridianOps Analytics Lab

技术栈：Python + Dash + Plotly + pandas

业务对象：履约 KPI、异常检测、预测补货、数据质量、实验指标

## 快速开始

### 1. 安装依赖

```bash
# 安装核心依赖
pip install -e .

# 安装开发依赖（用于测试和代码检查）
pip install -e ".[dev]"
```

### 2. 启动应用

```bash
# 使用默认示例数据启动（无需准备数据文件）
python app.py

# 应用将在 http://localhost:8050 启动
```

---

## 工程化命令

### 测试命令

```bash
# 运行所有测试
python -m pytest tests/ -v

# 或使用便捷脚本
python -m scripts.run_tests

# 运行测试并生成覆盖率报告
python -m pytest tests/ -v --cov=. --cov-report=html
```

### 样例数据生成

数据是**动态生成**的，不会将大数据文件提交到代码仓库。

```bash
# 生成默认参数的样例数据（1000条订单，最近30天）
python -m scripts.generate_sample_data

# 生成指定数量的订单
python -m scripts.generate_sample_data --num-orders 5000

# 生成数据并保存到 CSV 文件（可选，用于自定义数据场景）
python -m scripts.generate_sample_data --output ./data/sample_data.csv

# 生成自定义日期范围的数据
python -m scripts.generate_sample_data --start-date 2024-01-01 --end-date 2024-03-31

# 显示详细统计信息
python -m scripts.generate_sample_data --verbose
```

### 数据质量检查入口

```bash
# 使用默认示例数据进行检查
python -m scripts.data_quality_check

# 检查指定的 CSV 文件
python -m scripts.data_quality_check --data-path ./data/sample_data.csv

# 输出 JSON 格式的报告（便于程序解析）
python -m scripts.data_quality_check --json

# 将报告保存到文件
python -m scripts.data_quality_check --output ./reports/quality_report.txt

# 发现错误时返回非零退出码（用于 CI/CD 流水线）
python -m scripts.data_quality_check --fail-on-error
```

#### 数据质量检查项

| 检查项 | 严重级别 | 说明 |
|--------|----------|------|
| 空数据框 | Error | 数据集为空，无任何数据 |
| 缺少必需列 | Error | 缺少关键业务字段 |
| 重复订单号 | Error | 存在重复的订单 ID |
| 无效日期格式 | Error | 日期字段格式不正确 |
| 承诺日期早于下单日期 | Error | 业务逻辑错误 |
| 实际配送日期早于下单日期 | Error | 业务逻辑错误 |
| 负值订单金额 | Error | 业务逻辑错误 |
| 负值商品数量 | Error | 业务逻辑错误 |
| 准时率逻辑不一致 | Warning | on_time 字段与日期计算结果不符 |
| 延迟订单未标记异常 | Warning | 业务规则不完整 |
| 异常订单缺少类型 | Warning | 数据不完整 |
| 关键字段缺失值 | Warning | 数据完整性问题 |
| 零值订单金额 | Info | 需要确认业务合理性 |
| 零值商品数量 | Info | 需要确认业务合理性 |

---

## 失败排查说明

### 常见问题及解决方案

#### 1. 依赖安装失败

**问题现象：**
```
ERROR: Could not find a version that satisfies the requirement dash>=2.0.0
```

**解决方案：**
```bash
# 检查 Python 版本（需要 3.9+）
python --version

# 升级 pip
python -m pip install --upgrade pip

# 使用国内镜像源
pip install -e . -i https://pypi.tuna.tsinghua.edu.cn/simple
```

#### 2. 测试运行失败

**问题现象：**
```
ModuleNotFoundError: No module named 'pytest'
```

**解决方案：**
```bash
# 安装开发依赖
pip install -e ".[dev]"

# 或单独安装 pytest
pip install pytest
```

**问题现象：**
```
AssertionError: 测试失败
```

**排查步骤：**
1. 查看详细错误信息：
   ```bash
   python -m pytest tests/ -v --tb=long
   ```
2. 检查是否有代码修改影响了现有逻辑
3. 确认测试数据与预期一致

#### 3. 数据质量检查发现错误

**问题现象：**
质量检查报告中包含 Error 级别的问题。

**排查步骤：**
1. 查看详细的质量报告：
   ```bash
   python -m scripts.data_quality_check --verbose
   ```
2. 根据报告中的问题类型定位问题：
   - **缺少必需列**：检查数据文件是否完整
   - **重复订单号**：检查数据源是否有重复数据
   - **无效日期格式**：确认日期字段格式是否为 YYYY-MM-DD
   - **负值订单金额**：检查数据录入是否有误

**修复示例：**
```python
from data_loader import check_data_quality, generate_sample_fulfillment_data

# 生成数据
df = generate_sample_fulfillment_data(num_orders=1000)

# 检查质量
report = check_data_quality(df)

if not report["passed"]:
    print("发现数据质量问题：")
    for issue in report["issues"]:
        if issue["severity"] == "error":
            print(f"  [错误] {issue['issue_type']}: {issue['description']}")
```

#### 4. 应用启动失败

**问题现象：**
```
ImportError: cannot import name 'load_fulfillment_data'
```

**解决方案：**
```bash
# 确认当前目录正确
cd d:\workplace\openclaw-trae\runs\account_1\T025

# 确认依赖已安装
pip list | findstr dash pandas

# 以开发模式重新安装
pip install -e .
```

**问题现象：**
```
OSError: [WinError 10048] 通常每个套接字地址(协议/网络地址/端口)只允许使用一次。
```

**解决方案：**
```bash
# 端口 8050 被占用，修改 app.py 中的端口
# 或查找并结束占用进程
netstat -ano | findstr :8050
# 使用返回的 PID 结束进程
taskkill /PID <PID> /F
```

#### 5. 数据文件路径问题

**问题现象：**
```
FileNotFoundError: 数据文件未找到
```

**解决方案：**

**推荐做法（动态生成数据，无需文件）：**
```python
from data_loader import load_fulfillment_data

# 使用示例数据（无需准备文件）
df = load_fulfillment_data(use_sample=True, sample_params={"num_orders": 2000})
```

**如果需要使用自定义数据文件：**
```python
from data_loader import load_fulfillment_data
from pathlib import Path

# 使用相对路径（推荐，避免写死绝对路径）
project_root = Path(__file__).parent
data_path = project_root / "data" / "sample_data.csv"

# 检查文件是否存在
if data_path.exists():
    df = load_fulfillment_data(path=str(data_path), use_sample=True)  # use_sample=True 作为备用
else:
    # 文件不存在时使用示例数据
    df = load_fulfillment_data(use_sample=True)
```

#### 6. 数据加载异常

**问题现象：**
```
ValueError: 必须提供数据路径或启用示例数据
```

**解决方案：**
```python
from data_loader import load_fulfillment_data

# 方案1：启用示例数据（推荐用于开发和测试）
df = load_fulfillment_data(use_sample=True)

# 方案2：提供数据路径
df = load_fulfillment_data(path="./data/sample_data.csv")

# 方案3：两者都提供（文件不存在时自动回退到示例数据）
df = load_fulfillment_data(path="./data/sample_data.csv", use_sample=True)
```

### 调试技巧

#### 1. 启用详细日志

在代码中添加调试输出：
```python
import logging

logging.basicConfig(level=logging.DEBUG)
logger = logging.getLogger(__name__)

from data_loader import load_fulfillment_data, check_data_quality

df = load_fulfillment_data(use_sample=True)
logger.debug(f"加载了 {len(df)} 条数据")

report = check_data_quality(df)
logger.debug(f"质量检查结果: {'通过' if report['passed'] else '失败'}")
```

#### 2. 分步验证

```python
from data_loader import (
    generate_sample_fulfillment_data,
    check_data_quality,
    format_quality_report,
    filter_data,
    calculate_ontime_rate_by_date
)

# 步骤1：生成数据
df = generate_sample_fulfillment_data(num_orders=100)
print(f"步骤1: 生成 {len(df)} 条数据 ✓")

# 步骤2：检查质量
report = check_data_quality(df)
print(f"步骤2: 质量检查 {'通过' if report['passed'] else '失败'}")

# 步骤3：尝试数据操作
filtered = filter_data(df, start_date="2024-01-01", end_date="2024-12-31")
print(f"步骤3: 筛选后 {len(filtered)} 条数据 ✓")

# 步骤4：计算 KPI
daily_stats = calculate_ontime_rate_by_date(filtered)
print(f"步骤4: 计算了 {len(daily_stats)} 天的统计数据 ✓")
```

### 环境检查清单

遇到问题时，请按以下顺序检查：

1. **Python 版本**
   ```bash
   python --version  # 需要 3.9+
   ```

2. **依赖安装状态**
   ```bash
   pip list
   # 确认以下包已安装：
   # dash, plotly, pandas, numpy
   # pytest (开发依赖)
   ```

3. **当前工作目录**
   ```bash
   pwd  # 或 cd
   # 确认在项目根目录：d:\workplace\openclaw-trae\runs\account_1\T025
   ```

4. **项目安装状态**
   ```bash
   pip show analytics-lab
   # 如果没有输出，说明项目未安装，运行：
   # pip install -e .
   ```

5. **数据路径配置**
   - 确认没有使用写死的绝对路径
   - 推荐使用 `pathlib.Path` 处理路径
   - 优先使用动态生成的示例数据

---

## 项目结构

```
T025/
├── app.py                 # Dash 应用入口
├── data_loader.py         # 数据加载和处理模块（含数据质量检查）
├── pyproject.toml         # 项目配置和依赖管理
├── README.md              # 本文档
├── scripts/               # 工程化脚本
│   ├── __init__.py
│   ├── generate_sample_data.py   # 样例数据生成脚本
│   ├── data_quality_check.py    # 数据质量检查脚本
│   └── run_tests.py              # 测试运行脚本
└── tests/                 # 测试目录
    ├── test_app.py
    └── test_data_loader.py
```

---

## CI/CD 集成建议

### GitHub Actions 示例

```yaml
name: Analytics Lab CI

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      
      - name: Set up Python
        uses: actions/setup-python@v4
        with:
          python-version: '3.10'
      
      - name: Install dependencies
        run: |
          python -m pip install --upgrade pip
          pip install -e ".[dev]"
      
      - name: Run tests
        run: python -m pytest tests/ -v
      
      - name: Run data quality check
        run: python -m scripts.data_quality_check --fail-on-error
```

---

## 许可证

MeridianOps Analytics Lab © 2025
