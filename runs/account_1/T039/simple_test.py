#!/usr/bin/env python3
import sys
sys.path.insert(0, 'src')

from cli import desensitize_string, process_log_content
import json

print("Testing phone desensitization...")
result1 = desensitize_string("我的手机号是13812345678")
print(f"  输入: 我的手机号是13812345678")
print(f"  输出: {result1}")
print(f"  结果: {result1 == '我的手机号是138****5678'}")

print("\nTesting email desensitization...")
result2 = desensitize_string("邮箱是test@example.com")
print(f"  输入: 邮箱是test@example.com")
print(f"  输出: {result2}")
print(f"  结果: {result2 == '邮箱是tes****@example.com'}")

print("\nTesting nested JSON...")
test_data = {
    "user": {
        "phone": "13812345678",
        "email": "test@example.com",
        "tracking_id": "track_123456789012"
    }
}
content = json.dumps(test_data)
result3 = process_log_content(content)
print(f"  处理结果: {result3}")
