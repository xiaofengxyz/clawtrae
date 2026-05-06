#!/usr/bin/env python3
import sys
import os
import json
import tempfile
from pathlib import Path

sys.path.insert(0, 'src')
from cli import desensitize_string, process_log_content, app
from typer.testing import CliRunner

runner = CliRunner()

def run_tests():
    results = []
    
    # 测试手机号脱敏
    print("测试手机号脱敏...")
    phone_tests = [
        ("我的手机号是13812345678", "我的手机号是138****5678"),
        ("13812345678", "138****5678"),
        ("电话:13987654321,请联系", "电话:139****4321,请联系"),
    ]
    phone_pass = all(desensitize_string(inp) == exp for inp, exp in phone_tests)
    results.append(("手机号脱敏", phone_pass))
    
    # 测试邮箱脱敏
    print("测试邮箱脱敏...")
    email_tests = [
        ("邮箱是test@example.com", "邮箱是tes****@example.com"),
        ("邮箱:user.name@domain.co.uk", "邮箱:use****@domain.co.uk"),
    ]
    email_pass = all(desensitize_string(inp) == exp for inp, exp in email_tests)
    results.append(("邮箱脱敏", email_pass))
    
    # 测试 tracking_id 不被误伤
    print("测试 tracking_id 不被误伤...")
    tracking_tests = [
        ("tracking_123456789012", "tracking_123456789012"),
        ("tracking_13812345678", "tracking_13812345678"),
        ("user_13812345678", "user_13812345678"),
    ]
    tracking_pass = all(desensitize_string(inp) == exp for inp, exp in tracking_tests)
    results.append(("tracking_id 不被误伤", tracking_pass))
    
    # 测试嵌套 JSON 脱敏
    print("测试嵌套 JSON 脱敏...")
    test_data = {
        "user": {
            "name": "张三",
            "phone": "13812345678",
            "email": "zhangsan@test.com",
            "tracking_id": "track_123456789012",
            "contacts": [
                {"name": "李四", "phone": "13987654321", "email": "lisi@example.org"},
            ]
        }
    }
    content = json.dumps(test_data, ensure_ascii=False)
    processed = process_log_content(content)
    result = json.loads(processed)
    nested_pass = (
        result["user"]["phone"] == "138****5678"
        and result["user"]["email"] == "zha****@test.com"
        and result["user"]["tracking_id"] == "track_123456789012"
        and result["user"]["contacts"][0]["phone"] == "139****4321"
    )
    results.append(("嵌套 JSON 脱敏", nested_pass))
    
    # 测试文件不存在时的退出码
    print("测试文件不存在时的退出码...")
    non_existent = "non_existent_12345.json"
    result = runner.invoke(app, ["desensitize-log", non_existent])
    exit_pass = result.exit_code == 1
    results.append(("文件不存在退出码", exit_pass))
    
    # 测试失败不覆盖原文件
    print("测试失败不覆盖原文件...")
    original_content = '{"phone": "13812345678"}'
    with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False, encoding='utf-8') as f:
        f.write(original_content)
        temp_file = f.name
    try:
        with open(temp_file, 'r', encoding='utf-8') as f:
            before = f.read()
        result = runner.invoke(app, ["desensitize-log", temp_file, "--output-file", "nonexistent_dir/output.json"])
        with open(temp_file, 'r', encoding='utf-8') as f:
            after = f.read()
        failure_pass = result.exit_code == 1 and after == before
    finally:
        if os.path.exists(temp_file):
            os.unlink(temp_file)
    results.append(("失败不覆盖原文件", failure_pass))
    
    return results

def main():
    output_file = "test_summary.txt"
    with open(output_file, 'w', encoding='utf-8') as f:
        f.write("="*60 + "\n")
        f.write("日志脱敏功能完整测试\n")
        f.write("="*60 + "\n\n")
        
        results = run_tests()
        
        f.write("测试汇总:\n")
        f.write("-"*60 + "\n")
        all_passed = True
        for name, passed in results:
            status = "PASS" if passed else "FAIL"
            f.write(f"{name:25s} {status}\n")
            if not passed:
                all_passed = False
        
        f.write("-"*60 + "\n")
        if all_passed:
            f.write("所有测试通过！\n")
        else:
            f.write("部分测试失败！\n")
        f.write("="*60 + "\n")
    
    print(f"\n测试完成！结果已保存到: {output_file}")
    print("测试汇总:")
    with open(output_file, 'r', encoding='utf-8') as f:
        print(f.read())
    
    sys.exit(0 if all_passed else 1)

if __name__ == "__main__":
    main()
