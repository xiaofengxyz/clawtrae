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

def test_phone_desensitization():
    """测试手机号脱敏"""
    print("\n=== 测试手机号脱敏 ===")
    test_cases = [
        ("我的手机号是13812345678", "我的手机号是138****5678"),
        ("13812345678", "138****5678"),
        ("电话:13987654321,请联系", "电话:139****4321,请联系"),
        ("多个号码:13800001111和13999992222", "多个号码:138****1111和139****2222"),
    ]
    all_pass = True
    for input_str, expected in test_cases:
        result = desensitize_string(input_str)
        passed = result == expected
        print(f"  输入: {input_str}")
        print(f"  期望: {expected}")
        print(f"  实际: {result}")
        print(f"  结果: {'✓ 通过' if passed else '✗ 失败'}")
        if not passed:
            all_pass = False
        print()
    return all_pass

def test_email_desensitization():
    """测试邮箱脱敏"""
    print("\n=== 测试邮箱脱敏 ===")
    test_cases = [
        ("邮箱是test@example.com", "邮箱是tes****@example.com"),
        ("邮箱:user.name@domain.co.uk", "邮箱:use****@domain.co.uk"),
        ("联系:zhangsan123@test.org", "联系:zha****@test.org"),
    ]
    all_pass = True
    for input_str, expected in test_cases:
        result = desensitize_string(input_str)
        passed = result == expected
        print(f"  输入: {input_str}")
        print(f"  期望: {expected}")
        print(f"  实际: {result}")
        print(f"  结果: {'✓ 通过' if passed else '✗ 失败'}")
        if not passed:
            all_pass = False
        print()
    return all_pass

def test_tracking_id_no_match():
    """测试 tracking_id 不被误伤"""
    print("\n=== 测试 tracking_id 不被误伤 ===")
    test_cases = [
        ("tracking_123456789012", "tracking_123456789012"),
        ("tracking_13812345678", "tracking_13812345678"),
        ("user_13812345678", "user_13812345678"),
        ("track_123456789012", "track_123456789012"),
    ]
    all_pass = True
    for input_str, expected in test_cases:
        result = desensitize_string(input_str)
        passed = result == expected
        print(f"  输入: {input_str}")
        print(f"  期望: {expected}")
        print(f"  实际: {result}")
        print(f"  结果: {'✓ 通过' if passed else '✗ 失败'}")
        if not passed:
            all_pass = False
        print()
    return all_pass

def test_nested_json():
    """测试嵌套 JSON 脱敏"""
    print("\n=== 测试嵌套 JSON 脱敏 ===")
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
        }
    }
    content = json.dumps(test_data, ensure_ascii=False)
    processed = process_log_content(content)
    result = json.loads(processed)
    
    checks = [
        ("user.phone == 138****5678", result["user"]["phone"] == "138****5678"),
        ("user.email == zha****@test.com", result["user"]["email"] == "zha****@test.com"),
        ("user.tracking_id 不被脱敏", result["user"]["tracking_id"] == "track_123456789012"),
        ("contacts[0].phone == 139****4321", result["user"]["contacts"][0]["phone"] == "139****4321"),
        ("contacts[0].email == lis****@example.org", result["user"]["contacts"][0]["email"] == "lis****@example.org"),
        ("contacts[1].phone == 150****2222", result["user"]["contacts"][1]["phone"] == "150****2222"),
        ("contacts[1].email == wan****@mail.net", result["user"]["contacts"][1]["email"] == "wan****@mail.net"),
    ]
    
    all_pass = True
    print(f"  原始 JSON: {json.dumps(test_data, ensure_ascii=False, indent=2)}")
    print(f"\n  处理结果: {json.dumps(result, ensure_ascii=False, indent=2)}")
    print()
    for desc, passed in checks:
        print(f"  {desc}: {'✓ 通过' if passed else '✗ 失败'}")
        if not passed:
            all_pass = False
    return all_pass

def test_file_not_exists_exit_code():
    """测试文件不存在时的退出码"""
    print("\n=== 测试文件不存在时的退出码 ===")
    non_existent_file = "non_existent_file_12345.json"
    result = runner.invoke(app, ["desensitize-log", non_existent_file])
    passed = result.exit_code == 1 and "不存在" in result.stderr
    print(f"  尝试处理不存在的文件: {non_existent_file}")
    print(f"  退出码: {result.exit_code}")
    print(f"  错误信息: {result.stderr.strip()}")
    print(f"  结果: {'✓ 通过' if passed else '✗ 失败'}")
    return passed

def test_failure_does_not_override_original():
    """测试失败时不覆盖原文件"""
    print("\n=== 测试失败时不覆盖原文件 ===")
    original_content = '{"phone": "13812345678", "email": "test@example.com"}'
    
    with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False, encoding='utf-8') as f:
        f.write(original_content)
        temp_file = f.name
    
    try:
        with open(temp_file, 'r', encoding='utf-8') as f:
            before_content = f.read()
        
        if sys.platform.startswith('win'):
            print("  Windows 平台，使用临时文件名测试失败场景...")
            non_existent_dir = os.path.join(tempfile.gettempdir(), 'nonexistent_dir_12345')
            non_writable_output = os.path.join(non_existent_dir, 'output.json')
            result = runner.invoke(app, ["desensitize-log", temp_file, "--output-file", non_writable_output])
        else:
            os.chmod(temp_file, 0o444)
            result = runner.invoke(app, ["desensitize-log", temp_file])
        
        with open(temp_file, 'r', encoding='utf-8') as f:
            after_content = f.read()
        
        passed = result.exit_code == 1 and after_content == before_content
        print(f"  原文件内容: {before_content}")
        print(f"  命令退出码: {result.exit_code}")
        print(f"  处理后文件内容: {after_content}")
        print(f"  结果: {'✓ 通过' if passed else '✗ 失败'}")
        return passed
    finally:
        if not sys.platform.startswith('win'):
            try:
                os.chmod(temp_file, 0o666)
            except:
                pass
        if os.path.exists(temp_file):
            try:
                os.unlink(temp_file)
            except:
                pass

def main():
    print("=" * 60)
    print("日志脱敏功能完整测试")
    print("=" * 60)
    
    results = []
    results.append(("手机号脱敏", test_phone_desensitization()))
    results.append(("邮箱脱敏", test_email_desensitization()))
    results.append(("tracking_id 不被误伤", test_tracking_id_no_match()))
    results.append(("嵌套 JSON 脱敏", test_nested_json()))
    results.append(("文件不存在退出码", test_file_not_exists_exit_code()))
    results.append(("失败不覆盖原文件", test_failure_does_not_override_original()))
    
    print("\n" + "=" * 60)
    print("测试汇总")
    print("=" * 60)
    all_passed = True
    for name, passed in results:
        status = "✓ 通过" if passed else "✗ 失败"
        print(f"{name:25s} {status}")
        if not passed:
            all_passed = False
    
    print("=" * 60)
    if all_passed:
        print("所有测试通过！")
        sys.exit(0)
    else:
        print("部分测试失败！")
        sys.exit(1)

if __name__ == "__main__":
    main()
