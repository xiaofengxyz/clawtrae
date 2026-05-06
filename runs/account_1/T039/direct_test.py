#!/usr/bin/env python3
import sys
import os
import json
import tempfile
from pathlib import Path

# 确保我们可以导入 src 模块
sys.path.insert(0, str(Path(__file__).parent / "src"))

from cli import desensitize_string, process_log_content, app
from typer.testing import CliRunner

runner = CliRunner()

def run_all_tests():
    results = []
    
    # 测试 1: 手机号脱敏
    phone_ok = True
    phone_tests = [
        ("我的手机号是13812345678", "我的手机号是138****5678"),
        ("13812345678", "138****5678"),
    ]
    for inp, exp in phone_tests:
        res = desensitize_string(inp)
        if res != exp:
            phone_ok = False
    results.append(("手机号脱敏", phone_ok))
    
    # 测试 2: 邮箱脱敏
    email_ok = True
    email_tests = [
        ("邮箱是test@example.com", "邮箱是tes****@example.com"),
    ]
    for inp, exp in email_tests:
        res = desensitize_string(inp)
        if res != exp:
            email_ok = False
    results.append(("邮箱脱敏", email_ok))
    
    # 测试 3: tracking_id 不被误伤
    tracking_ok = True
    tracking_tests = [
        ("tracking_123456789012", "tracking_123456789012"),
    ]
    for inp, exp in tracking_tests:
        res = desensitize_string(inp)
        if res != exp:
            tracking_ok = False
    results.append(("tracking_id 不被误伤", tracking_ok))
    
    # 测试 4: 嵌套 JSON 脱敏
    test_data = {
        "user": {
            "phone": "13812345678",
            "email": "zhangsan@test.com",
            "tracking_id": "track_123456789012",
            "contacts": [{"phone": "13987654321", "email": "lisi@example.org"}]
        }
    }
    content = json.dumps(test_data)
    processed = process_log_content(content)
    res_data = json.loads(processed)
    nested_ok = (
        res_data["user"]["phone"] == "138****5678" and
        res_data["user"]["email"] == "zha****@test.com" and
        res_data["user"]["tracking_id"] == "track_123456789012" and
        res_data["user"]["contacts"][0]["phone"] == "139****4321"
    )
    results.append(("嵌套 JSON 脱敏", nested_ok))
    
    # 测试 5: 文件不存在时的退出码
    non_existent = "nonexistent_12345.json"
    cmd_result = runner.invoke(app, ["desensitize-log", non_existent])
    exit_ok = cmd_result.exit_code == 1
    results.append(("文件不存在退出码", exit_ok))
    
    # 测试 6: 失败不覆盖原文件
    original = '{"phone": "13812345678"}'
    with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False, encoding='utf-8') as f:
        f.write(original)
        temp_file = f.name
    try:
        with open(temp_file, 'r', encoding='utf-8') as f:
            before = f.read()
        bad_output = os.path.join(tempfile.gettempdir(), 'nonexistent_dir', 'out.json')
        cmd_result = runner.invoke(app, ["desensitize-log", temp_file, "--output-file", bad_output])
        with open(temp_file, 'r', encoding='utf-8') as f:
            after = f.read()
        failure_ok = cmd_result.exit_code == 1 and after == before
    finally:
        if os.path.exists(temp_file):
            os.unlink(temp_file)
    results.append(("失败不覆盖原文件", failure_ok))
    
    return results

def generate_report(results):
    lines = []
    lines.append("=" * 60)
    lines.append("日志脱敏功能完整测试报告")
    lines.append("=" * 60)
    lines.append("")
    
    all_passed = True
    for name, passed in results:
        status = "✅ 通过" if passed else "❌ 失败"
        lines.append(f"{name:25s} {status}")
        if not passed:
            all_passed = False
    
    lines.append("")
    lines.append("=" * 60)
    if all_passed:
        lines.append("所有测试通过！")
    else:
        lines.append("部分测试失败！")
    lines.append("=" * 60)
    
    return "\n".join(lines), all_passed

if __name__ == "__main__":
    test_results = run_all_tests()
    report, all_passed = generate_report(test_results)
    
    # 写入到输出文件
    output_file = Path(__file__).parent / "test_report.txt"
    with open(output_file, "w", encoding="utf-8") as f:
        f.write(report)
    
    # 同时也直接打印到标准输出
    print(report)
    print(f"\n报告已保存到: {output_file.absolute()}")
    
    sys.exit(0 if all_passed else 1)
