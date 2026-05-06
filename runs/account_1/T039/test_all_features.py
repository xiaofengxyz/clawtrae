#!/usr/bin/env python3
"""测试所有日志脱敏功能的独立脚本"""

import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'src'))

from cli import desensitize_string, process_log_content
import json

print("=" * 60)
print("日志脱敏功能测试")
print("=" * 60)

print("\n1. 测试手机号脱敏:")
test_cases = [
    "我的手机号是13812345678",
    "电话:13987654321,请联系",
    "15011112222"
]
for case in test_cases:
    result = desensitize_string(case)
    print(f"  输入: {case}")
    print(f"  输出: {result}")
    print()

print("\n2. 测试邮箱脱敏:")
test_cases = [
    "我的邮箱是test@example.com",
    "邮箱:user.name@domain.co.uk",
    "alice@test.net"
]
for case in test_cases:
    result = desensitize_string(case)
    print(f"  输入: {case}")
    print(f"  输出: {result}")
    print()

print("\n3. 测试 tracking_id 误伤保护:")
test_cases = [
    "tracking_13812345678",
    "user_13812345678",
    "id_13812345678abc"
]
for case in test_cases:
    result = desensitize_string(case)
    print(f"  输入: {case}")
    print(f"  输出: {result}")
    print(f"  是否不变: {case == result}")
    print()

print("\n4. 测试嵌套 JSON 脱敏:")
test_data = {
    "user": {
        "name": "张三",
        "phone": "13812345678",
        "email": "zhangsan@test.com",
        "tracking_id": "track_123456789012",
        "contacts": [
            {"name": "李四", "phone": "13987654321", "email": "lisi@example.org"},
            {"name": "王五", "phone": "15011112222", "email": "wangwu@mail.net"}
        ]
    },
    "message": "用户 13812345678 (zhangsan@test.com) 提交订单，tracking_123456789012"
}
content = json.dumps(test_data, ensure_ascii=False, indent=2)
print("  原始数据:")
print(content)
print("\n  处理后数据:")
processed = process_log_content(content)
print(processed)

print("\n" + "=" * 60)
print("测试完成!")
print("=" * 60)
