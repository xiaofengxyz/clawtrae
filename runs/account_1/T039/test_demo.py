#!/usr/bin/env python3
"""测试日志脱敏功能的演示脚本"""

from src.cli import desensitize_string, process_log_content
import json

print("=== 测试 1: 基本手机号脱敏 ===")
test1 = "我的手机号是13812345678"
result1 = desensitize_string(test1)
print(f"输入: {test1}")
print(f"输出: {result1}")
print(f"✅ 成功" if result1 == "我的手机号是138****5678" else "❌ 失败")
print()

print("=== 测试 2: 避免误伤 tracking_id ===")
test2 = "tracking_id: track_123456789012, 手机号: 13987654321"
result2 = desensitize_string(test2)
print(f"输入: {test2}")
print(f"输出: {result2}")
print(f"✅ tracking_id 保持不变" if "track_123456789012" in result2 else "❌ tracking_id 被误伤")
print(f"✅ 手机号被脱敏" if "139****4321" in result2 else "❌ 手机号未脱敏")
print()

print("=== 测试 3: 嵌套 JSON 脱敏 ===")
test_data = {
    "user": {
        "name": "张三",
        "phone": "13812345678",
        "contacts": [
            {"name": "李四", "phone": "13987654321"},
            {"name": "王五", "phone": "15011112222"}
        ]
    },
    "tracking_id": "track_123456789012"
}
test3 = json.dumps(test_data, ensure_ascii=False)
result3 = process_log_content(test3)
result3_data = json.loads(result3)
print(f"输入: {json.dumps(test_data, ensure_ascii=False, indent=2)}")
print(f"\n输出: {json.dumps(result3_data, ensure_ascii=False, indent=2)}")
print()

print("验证嵌套 JSON 脱敏结果:")
print(f"  - user.phone: {result3_data['user']['phone']} {'✅' if result3_data['user']['phone'] == '138****5678' else '❌'}")
print(f"  - user.contacts[0].phone: {result3_data['user']['contacts'][0]['phone']} {'✅' if result3_data['user']['contacts'][0]['phone'] == '139****4321' else '❌'}")
print(f"  - user.contacts[1].phone: {result3_data['user']['contacts'][1]['phone']} {'✅' if result3_data['user']['contacts'][1]['phone'] == '150****2222' else '❌'}")
print(f"  - tracking_id: {result3_data['tracking_id']} {'✅' if result3_data['tracking_id'] == 'track_123456789012' else '❌'}")
print()

print("=== 所有测试完成 ===")
