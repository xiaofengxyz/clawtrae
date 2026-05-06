# 测试指南

## 运行测试

### 方式一：使用独立脚本（推荐）
直接在命令行运行完整测试：
```bash
python run_tests.py
```

### 方式二：使用 pytest
运行 pytest 测试：
```bash
python -m pytest tests/test_cli.py -v
```

## 测试覆盖范围

| 测试名称 | 功能点 | 状态 |
|---------|-------|------|
| test_filter_events_includes_end_time | 时间闭区间（包含结束时间点） | ✅ |
| test_dry_run_counts_failures_correctly | dry-run 失败计数 | ✅ |
| test_replay_progress_output | 进度输出 | ✅ |
| test_exit_codes | 退出码（成功/失败/文件不存在） | ✅ |
| test_bad_event_report | 坏事件报告（生成报告文件） | ✅ |
| test_dry_run_summary | dry-run 汇总信息完整 | ✅ |

## 手动测试命令

### 测试时间闭区间
```bash
python -m src.cli replay test_issues.json --start "2024-05-03T21:59:59Z" --end "2024-05-03T22:00:00Z" --dry-run
```

### 测试 dry-run 汇总
```bash
python -m src.cli replay test_failures.json --dry-run
```

### 测试坏事件报告
```bash
python -m src.cli replay test_failures.json --dry-run --report failed_report.json
```
