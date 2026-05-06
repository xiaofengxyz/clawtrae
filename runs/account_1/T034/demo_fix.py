#!/usr/bin/env python3
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))

from src.cli import (
    validate_event_file,
    filter_events_by_time,
    process_event,
    dry_run_process_event,
    Event
)
import datetime

print("=" * 70)
print("演示修复")
print("=" * 70)
print()

print("测试1：时间范围结束点是否被正确包含")
print("-" * 70)
events = validate_event_file('test_issues.json')
filtered = filter_events_by_time(events, '2024-05-03T21:59:59Z', '2024-05-03T22:00:00Z')
print(f"总事件数: {len(events)}")
print(f"筛选后事件数: {len(filtered)}")
print(f"筛选出的事件: {[e.event_id for e in filtered]}")
print()

print("测试2：dry-run 模式下失败事件处理")
print("-" * 70)
test_events = validate_event_file('test_failures.json')
success_count = 0
fail_count = 0
for event in test_events:
    # 测试 dry-run 处理
    result = dry_run_process_event(event)
    if result:
        success_count += 1
        print(f"✓ {event.event_id}: 成功")
    else:
        fail_count += 1
        print(f"✗ {event.event_id}: 失败")

print()
print(f"总计: 成功 {success_count} 个, 失败 {fail_count} 个")
print()

print("=" * 70)
print("复现命令")
print("=" * 70)
print("1. 测试时间范围问题:")
print("   python -m src.cli replay test_issues.json --start \"2024-05-03T21:59:59Z\" --end \"2024-05-03T22:00:00Z\"")
print()
print("2. 测试 dry-run 失败计数:")
print("   python -m src.cli replay test_failures.json --dry-run")
print()
print("3. 运行完整测试:")
print("   pytest tests/test_cli.py -v")
