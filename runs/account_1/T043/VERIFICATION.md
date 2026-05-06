# 问题修复验证文档

## 问题 1: 时区聚合问题修复

### 问题描述
按本地时区聚合会让 UTC 数据跨天错位。例如：
- UTC 23:30 (5月6日) → 本地时区 07:30 (5月7日)，导致同一天的记录被分到不同天。

### 修复方案
添加了两个聚合函数：
- `aggregate_by_day_utc()` - 始终使用 UTC 日期聚合，避免跨天错位
- `aggregate_by_day_local(tz)` - 可选指定时区聚合，正确转换时间

### 使用方法
```python
from app import aggregate_by_day_utc, aggregate_by_day_local

# UTC 聚合（推荐用于分析）
agg_utc = aggregate_by_day_utc(df)

# 本地时区聚合
agg_local = aggregate_by_day_local(df, tz="Asia/Shanghai")
```

---

## 问题 2: 异常处理问题修复

### 问题描述
数据路径不存在时只抛出 pandas 原始异常，没有适当的错误处理。

### 修复方案
增强了 `load_events()` 函数：
- 文件不存在 → `DataLoadError("File not found: {path}")
- 文件为空 → `DataLoadError("File is empty: {path}")
- 解析错误 → `DataLoadError("Failed to parse CSV file {path}: {error}")

### 使用方法
```python
from app import load_events, DataLoadError
from pathlib import Path

try:
    df = load_events(Path("events.csv"))
except DataLoadError as e:
    print(f"加载失败: {e}")
```

---

## 数据结构
新增了详细的测试用例在 `tests/test_app.py` 中，可通过 pytest 运行。
