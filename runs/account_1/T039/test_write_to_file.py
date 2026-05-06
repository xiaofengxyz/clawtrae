#!/usr/bin/env python3
import sys
sys.path.insert(0, 'src')

from cli import desensitize_string, process_log_content
import json

with open('test_output.txt', 'w', encoding='utf-8') as f:
    f.write("Testing phone desensitization...\n")
    result1 = desensitize_string("我的手机号是13812345678")
    f.write(f"  输入: 我的手机号是13812345678\n")
    f.write(f"  输出: {result1}\n")
    f.write(f"  结果: {result1 == '我的手机号是138****5678'}\n")
    
    f.write("\nTesting email desensitization...\n")
    result2 = desensitize_string("邮箱是test@example.com")
    f.write(f"  输入: 邮箱是test@example.com\n")
    f.write(f"  输出: {result2}\n")
    f.write(f"  结果: {result2 == '邮箱是tes****@example.com'}\n")
    
    f.write("\nTesting tracking_id...\n")
    result3 = desensitize_string("tracking_13812345678")
    f.write(f"  输入: tracking_13812345678\n")
    f.write(f"  输出: {result3}\n")
    f.write(f"  结果: {result3 == 'tracking_13812345678'}\n")
    
    f.write("\nTesting nested JSON...\n")
    test_data = {
        "user": {
            "phone": "13812345678",
            "email": "test@example.com",
            "tracking_id": "track_123456789012",
            "contacts": [{"phone": "13987654321", "email": "lisi@test.org"}]
        }
    }
    content = json.dumps(test_data, ensure_ascii=False)
    result4 = process_log_content(content)
    f.write(f"  处理结果: {result4}\n")

print("测试完成，结果已写入 test_output.txt")
