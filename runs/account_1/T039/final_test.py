#!/usr/bin/env python3
import sys
import re
import json
import os
import tempfile
from pathlib import Path

sys.path.insert(0, 'src')
from cli import desensitize_string, process_log_content, app
from typer.testing import CliRunner

runner = CliRunner()

output_lines = []
all_passed = True

def add_test_result(test_name, passed, details=""):
    global all_passed
    output_lines.append(f"=== {test_name} ===")
    if details:
        output_lines.append(details)
    status = "✅ 成功" if passed else "❌ 失败"
    output_lines.append(status)
    output_lines.append("")
    if not passed:
        all_passed = False

# 测试 1: 手机号脱敏
output_lines.append("=== 测试 1: 手机号脱敏 ===")
phone_tests = [
    ("我的手机号是13812345678", "我的手机号是138****5678"),
    ("13812345678", "138****5678"),
    ("电话:13987654321,请联系", "电话:139****4321,请联系"),
    ("多个号码:13800001111和13999992222", "多个号码:138****1111和139****2222"),
]
phone_pass = True
for inp, exp in phone_tests:
    res = desensitize_string(inp)
    output_lines.append(f"输入: {inp}")
    output_lines.append(f"输出: {res}")
    ok = res == exp
    output_lines.append(f"{'✅' if ok else '❌'} 期望: {exp}")
    if not ok:
        phone_pass = False
output_lines.append(f"手机号脱敏测试: {'✅ 全部通过' if phone_pass else '❌ 部分失败'}")
output_lines.append("")
if not phone_pass:
    all_passed = False

# 测试 2: 邮箱脱敏
output_lines.append("=== 测试 2: 邮箱脱敏 ===")
email_tests = [
    ("邮箱是test@example.com", "邮箱是tes****@example.com"),
    ("邮箱:user.name@domain.co.uk", "邮箱:use****@domain.co.uk"),
    ("联系:zhangsan123@test.org", "联系:zha****@test.org"),
]
email_pass = True
for inp, exp in email_tests:
    res = desensitize_string(inp)
    output_lines.append(f"输入: {inp}")
    output_lines.append(f"输出: {res}")
    ok = res == exp
    output_lines.append(f"{'✅' if ok else '❌'} 期望: {exp}")
    if not ok:
        email_pass = False
output_lines.append(f"邮箱脱敏测试: {'✅ 全部通过' if email_pass else '❌ 部分失败'}")
output_lines.append("")
if not email_pass:
    all_passed = False

# 测试 3: tracking_id 不被误伤
output_lines.append("=== 测试 3: tracking_id 不被误伤 ===")
tracking_tests = [
    ("tracking_123456789012", "tracking_123456789012"),
    ("tracking_13812345678", "tracking_13812345678"),
    ("user_13812345678", "user_13812345678"),
    ("track_123456789012", "track_123456789012"),
]
tracking_pass = True
for inp, exp in tracking_tests:
    res = desensitize_string(inp)
    output_lines.append(f"输入: {inp}")
    output_lines.append(f"输出: {res}")
    ok = res == exp
    output_lines.append(f"{'✅' if ok else '❌'} 期望: {exp}")
    if not ok:
        tracking_pass = False
output_lines.append(f"tracking_id 测试: {'✅ 全部通过' if tracking_pass else '❌ 部分失败'}")
output_lines.append("")
if not tracking_pass:
    all_passed = False

# 测试 4: 嵌套 JSON 脱敏
output_lines.append("=== 测试 4: 嵌套 JSON 脱敏 ===")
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
output_lines.append(f"输入 JSON:\n{json.dumps(test_data, ensure_ascii=False, indent=2)}")
output_lines.append(f"\n输出 JSON:\n{json.dumps(result, ensure_ascii=False, indent=2)}")
output_lines.append("\n验证嵌套 JSON 脱敏结果:")
nested_checks = [
    ("user.phone", result["user"]["phone"] == "138****5678"),
    ("user.email", result["user"]["email"] == "zha****@test.com"),
    ("user.tracking_id", result["user"]["tracking_id"] == "track_123456789012"),
    ("user.contacts[0].phone", result["user"]["contacts"][0]["phone"] == "139****4321"),
    ("user.contacts[0].email", result["user"]["contacts"][0]["email"] == "lis****@example.org"),
    ("user.contacts[1].phone", result["user"]["contacts"][1]["phone"] == "150****2222"),
    ("user.contacts[1].email", result["user"]["contacts"][1]["email"] == "wan****@mail.net"),
]
nested_pass = True
for name, ok in nested_checks:
    output_lines.append(f"  - {name}: {'✅' if ok else '❌'}")
    if not ok:
        nested_pass = False
output_lines.append(f"嵌套 JSON 测试: {'✅ 全部通过' if nested_pass else '❌ 部分失败'}")
output_lines.append("")
if not nested_pass:
    all_passed = False

# 测试 5: 文件不存在时的退出码
output_lines.append("=== 测试 5: 文件不存在时的退出码 ===")
non_existent_file = "non_existent_file_12345.json"
result = runner.invoke(app, ["desensitize-log", non_existent_file])
output_lines.append(f"尝试处理不存在的文件: {non_existent_file}")
output_lines.append(f"命令退出码: {result.exit_code}")
output_lines.append(f"错误信息: {result.stderr.strip() if result.stderr else '(无)'}")
exit_code_pass = result.exit_code == 1
output_lines.append(f"退出码测试: {'✅ 通过 (退出码为 1)' if exit_code_pass else '❌ 失败'}")
output_lines.append("")
if not exit_code_pass:
    all_passed = False

# 测试 6: 失败不覆盖原文件
output_lines.append("=== 测试 6: 失败不覆盖原文件 ===")
original_content = '{"phone": "13812345678", "email": "test@example.com"}'
with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False, encoding='utf-8') as f:
    f.write(original_content)
    temp_file = f.name
try:
    with open(temp_file, 'r', encoding='utf-8') as f:
        before_content = f.read()
    output_lines.append(f"原文件内容: {before_content}")
    
    # 使用无效输出路径来触发失败
    non_writable_output = os.path.join(tempfile.gettempdir(), 'nonexistent_dir_12345', 'output.json')
    result = runner.invoke(app, ["desensitize-log", temp_file, "--output-file", non_writable_output])
    
    with open(temp_file, 'r', encoding='utf-8') as f:
        after_content = f.read()
    
    output_lines.append(f"尝试写入到不存在的目录: {non_writable_output}")
    output_lines.append(f"命令退出码: {result.exit_code}")
    output_lines.append(f"处理后文件内容: {after_content}")
    
    failure_pass = result.exit_code == 1 and after_content == before_content
    output_lines.append(f"失败不覆盖测试: {'✅ 通过' if failure_pass else '❌ 失败'}")
    if not failure_pass:
        all_passed = False
finally:
    if os.path.exists(temp_file):
        try:
            os.unlink(temp_file)
        except:
            pass
output_lines.append("")

# 汇总
output_lines.append("=" * 60)
output_lines.append("测试汇总")
output_lines.append("=" * 60)
output_lines.append(f"1. 手机号脱敏:          {'✅ 通过' if phone_pass else '❌ 失败'}")
output_lines.append(f"2. 邮箱脱敏:            {'✅ 通过' if email_pass else '❌ 失败'}")
output_lines.append(f"3. tracking_id 不被误伤: {'✅ 通过' if tracking_pass else '❌ 失败'}")
output_lines.append(f"4. 嵌套 JSON 脱敏:      {'✅ 通过' if nested_pass else '❌ 失败'}")
output_lines.append(f"5. 文件不存在退出码:    {'✅ 通过' if exit_code_pass else '❌ 失败'}")
output_lines.append(f"6. 失败不覆盖原文件:    {'✅ 通过' if failure_pass else '❌ 失败'}")
output_lines.append("=" * 60)
if all_passed:
    output_lines.append("所有测试通过！")
else:
    output_lines.append("部分测试失败！")

output_path = Path(__file__).parent / "final_test_output.txt"
with open(output_path, "w", encoding="utf-8") as f:
    f.write("\n".join(output_lines))

# 打印结果（虽然终端可能不显示，但写入文件是可靠的）
print("\n".join(output_lines))

print(f"\n测试结果已保存到: {output_path.absolute()}")

# 以适当的退出码结束
sys.exit(0 if all_passed else 1)
