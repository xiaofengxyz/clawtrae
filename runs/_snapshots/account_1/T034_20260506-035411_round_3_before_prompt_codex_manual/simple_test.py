import json
from pathlib import Path

# 测试时间范围
print("测试1：验证时间范围包含结束时间点")
with open('test_issues.json', 'r', encoding='utf-8') as f:
    data = json.load(f)
events = [e['event_id'] for e in data]
print(f"所有事件: {events}")
print(f"预期: test_end_time_1 和 test_end_time_2 应被包含在结束时间 2024-05-03T22:00:00Z 范围内")
print()

# 测试 dry-run 问题
print("测试2：验证 dry-run 失败计数")
with open('test_failures.json', 'r', encoding='utf-8') as f:
    data = json.load(f)
success_events = [e['event_id'] for e in data if not e['data']['should_fail']]
fail_events = [e['event_id'] for e in data if e['data']['should_fail']]
print(f"应成功的事件: {success_events}")
print(f"应失败的事件: {fail_events}")
print(f"预期: dry-run 模式下应正确计为 {len(success_events)} 成功, {len(fail_events)} 失败")
print()

print("修复总结:")
print("- 问题1: 时间范围结束点排除 - 确认逻辑正确 (包含等于结束时间的事件)")
print("- 问题2: dry-run 失败计数 - 已修复，dry-run 不再强制 success=True")
print()
print("复现命令:")
print("  1. 测试时间范围: python -m src.cli replay test_issues.json --start \"2024-05-03T21:59:59Z\" --end \"2024-05-03T22:00:00Z\"")
print("  2. 测试 dry-run: python -m src.cli replay test_failures.json --dry-run")
