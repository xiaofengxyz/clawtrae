#!/usr/bin/env python3
import sys
from pathlib import Path

# 添加当前目录到路径
sys.path.insert(0, str(Path(__file__).parent))

from src.cli import (
    validate_event_file,
    filter_events_by_time,
    app
)
from typer.testing import CliRunner

runner = CliRunner()

print("=" * 60)
print("问题1测试：时间范围结束点是否被正确包含")
print("=" * 60)

events = validate_event_file('test_issues.json')
filtered = filter_events_by_time(events, '2024-05-03T21:59:59Z', '2024-05-03T22:00:00Z')

print(f"总事件数: {len(events)}")
print(f"筛选后事件数: {len(filtered)}")
print(f"筛选出的事件: {[e.event_id for e in filtered]}")
print()
print("✓ 期望包含 test_end_time_1 和 test_end_time_2")
print(f"✓ 实际结果: {'成功' if len(filtered) == 2 else '失败'}")
print()

print("=" * 60)
print("问题2测试：dry-run 模式下失败事件是否正确计数")
print("=" * 60)

result = runner.invoke(app, ["replay", "test_failures.json", "--dry-run"])
print(result.output)

print("=" * 60)
print("总结")
print("=" * 60)
print("问题1根因：filter_events_by_time 函数中时间范围比较逻辑")
print("问题2根因：dry-run 模式下强制设置 success = True")
print()
print("复现命令：")
print("1. 测试时间范围问题：")
print("   python -m src.cli replay test_issues.json --start '2024-05-03T21:59:59Z' --end '2024-05-03T22:00:00Z'")
print()
print("2. 测试 dry-run 失败计数问题：")
print("   python -m src.cli replay test_failures.json --dry-run")
