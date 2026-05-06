#!/usr/bin/env python3
import re
import json
import os
from pathlib import Path


def desensitize_string(text: str) -> str:
    phone_pattern = r'(?<![a-zA-Z0-9_-])(1[3-9]\d)(\d{4})(\d{4})(?![a-zA-Z0-9_-])'
    
    def phone_replacement(match):
        return f'{match.group(1)}****{match.group(3)}'
    
    result = re.sub(phone_pattern, phone_replacement, text)
    return result


def traverse_and_desensitize(obj):
    if isinstance(obj, dict):
        return {k: traverse_and_desensitize(v) for k, v in obj.items()}
    elif isinstance(obj, list):
        return [traverse_and_desensitize(item) for item in obj]
    elif isinstance(obj, str):
        return desensitize_string(obj)
    else:
        return obj


def process_log_content(content: str) -> str:
    try:
        data = json.loads(content)
        processed = traverse_and_desensitize(data)
        return json.dumps(processed, ensure_ascii=False, indent=2)
    except json.JSONDecodeError:
        return process_text_lines(content)


def process_text_lines(content: str) -> str:
    lines = content.split('\n')
    processed_lines = []
    for line in lines:
        try:
            data = json.loads(line)
            processed = traverse_and_desensitize(data)
            processed_lines.append(json.dumps(processed, ensure_ascii=False))
        except json.JSONDecodeError:
            processed_lines.append(desensitize_string(line))
    return '\n'.join(processed_lines)


output_lines = []

output_lines.append("=== 测试 1: 基本手机号脱敏 ===")
test1 = "我的手机号是13812345678"
result1 = desensitize_string(test1)
output_lines.append(f"输入: {test1}")
output_lines.append(f"输出: {result1}")
output_lines.append(f"✅ 成功" if result1 == "我的手机号是138****5678" else "❌ 失败")
output_lines.append("")

output_lines.append("=== 测试 2: 避免误伤 tracking_id ===")
test2 = "tracking_id: track_123456789012, 手机号: 13987654321"
result2 = desensitize_string(test2)
output_lines.append(f"输入: {test2}")
output_lines.append(f"输出: {result2}")
output_lines.append(f"✅ tracking_id 保持不变" if "track_123456789012" in result2 else "❌ tracking_id 被误伤")
output_lines.append(f"✅ 手机号被脱敏" if "139****4321" in result2 else "❌ 手机号未脱敏")
output_lines.append("")

output_lines.append("=== 测试 3: 嵌套 JSON 脱敏 ===")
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
output_lines.append(f"输入: {json.dumps(test_data, ensure_ascii=False, indent=2)}")
output_lines.append(f"\n输出: {json.dumps(result3_data, ensure_ascii=False, indent=2)}")
output_lines.append("")
output_lines.append("验证嵌套 JSON 脱敏结果:")
output_lines.append(f"  - user.phone: {result3_data['user']['phone']} {'✅' if result3_data['user']['phone'] == '138****5678' else '❌'}")
output_lines.append(f"  - user.contacts[0].phone: {result3_data['user']['contacts'][0]['phone']} {'✅' if result3_data['user']['contacts'][0]['phone'] == '139****4321' else '❌'}")
output_lines.append(f"  - user.contacts[1].phone: {result3_data['user']['contacts'][1]['phone']} {'✅' if result3_data['user']['contacts'][1]['phone'] == '150****2222' else '❌'}")
output_lines.append(f"  - tracking_id: {result3_data['tracking_id']} {'✅' if result3_data['tracking_id'] == 'track_123456789012' else '❌'}")
output_lines.append("")
output_lines.append("=== 所有测试完成 ===")

with open("standalone_test_output.txt", "w", encoding="utf-8") as f:
    f.write("\n".join(output_lines))

print("Test completed! Output written to standalone_test_output.txt")
