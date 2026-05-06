#!/usr/bin/env python3
import sys
import os
import json
import tempfile
from pathlib import Path

# 导入我们的模块
sys.path.insert(0, str(Path(__file__).parent / "src"))
from cli import desensitize_string, process_log_content, app
from typer.testing import CliRunner

runner = CliRunner()

# 运行所有测试
report_lines = []
all_passed = True

# 测试 1: 手机号脱敏
report_lines.append("=== 测试 1: 手机号脱敏 ===")
phone_cases = [
    ("我的手机号是13812345678", "我的手机号是138****5678"),
    ("13812345678", "138****5678"),
]
phone_ok = True
for inp, exp in phone_cases:
    res = desensitize_string(inp)
    ok = res == exp
    report_lines.append(f"输入: {inp}")
    report_lines.append(f"输出: {res}")
    report_lines.append(f"{'✅' if ok else '❌'} 期望: {exp}")
    if not ok:
        phone_ok = False
report_lines.append(f"手机号测试: {'✅ 全部通过' if phone_ok else '❌ 部分失败'}")
report_lines.append("")
if not phone_ok:
    all_passed = False

# 测试 2: 邮箱脱敏
report_lines.append("=== 测试 2: 邮箱脱敏 ===")
email_cases = [
    ("邮箱是test@example.com", "邮箱是tes****@example.com"),
]
email_ok = True
for inp, exp in email_cases:
    res = desensitize_string(inp)
    ok = res == exp
    report_lines.append(f"输入: {inp}")
    report_lines.append(f"输出: {res}")
    report_lines.append(f"{'✅' if ok else '❌'} 期望: {exp}")
    if not ok:
        email_ok = False
report_lines.append(f"邮箱测试: {'✅ 全部通过' if email_ok else '❌ 部分失败'}")
report_lines.append("")
if not email_ok:
    all_passed = False

# 测试 3: tracking_id 不被误伤
report_lines.append("=== 测试 3: tracking_id 不被误伤 ===")
tracking_cases = [
    ("tracking_123456789012", "tracking_123456789012"),
    ("tracking_13812345678", "tracking_13812345678"),
]
tracking_ok = True
for inp, exp in tracking_cases:
    res = desensitize_string(inp)
    ok = res == exp
    report_lines.append(f"输入: {inp}")
    report_lines.append(f"输出: {res}")
    report_lines.append(f"{'✅' if ok else '❌'} 期望: {exp}")
    if not ok:
        tracking_ok = False
report_lines.append(f"tracking_id 测试: {'✅ 全部通过' if tracking_ok else '❌ 部分失败'}")
report_lines.append("")
if not tracking_ok:
    all_passed = False

# 测试 4: 嵌套 JSON 脱敏
report_lines.append("=== 测试 4: 嵌套 JSON 脱敏 ===")
test_data = {
    "user": {
        "name": "张三",
        "phone": "13812345678",
        "email": "zhangsan@test.com",
        "tracking_id": "track_123456789012",
        "contacts": [
            {"name": "李四", "phone": "13987654321", "email": "lisi@example.org"}
        ]
    }
}
content = json.dumps(test_data, ensure_ascii=False)
processed = process_log_content(content)
res_data = json.loads(processed)
report_lines.append(f"输入 JSON:\n{json.dumps(test_data, ensure_ascii=False, indent=2)}")
report_lines.append(f"\n输出 JSON:\n{json.dumps(res_data, ensure_ascii=False, indent=2)}")
report_lines.append("\n验证:")
nested_ok = True
checks = [
    ("user.phone", res_data["user"]["phone"] == "138****5678"),
    ("user.email", res_data["user"]["email"] == "zha****@test.com"),
    ("user.tracking_id", res_data["user"]["tracking_id"] == "track_123456789012"),
    ("user.contacts[0].phone", res_data["user"]["contacts"][0]["phone"] == "139****4321"),
    ("user.contacts[0].email", res_data["user"]["contacts"][0]["email"] == "lis****@example.org"),
]
for name, ok in checks:
    report_lines.append(f"  {name}: {'✅' if ok else '❌'}")
    if not ok:
        nested_ok = False
report_lines.append(f"嵌套 JSON 测试: {'✅ 全部通过' if nested_ok else '❌ 部分失败'}")
report_lines.append("")
if not nested_ok:
    all_passed = False

# 测试 5: 文件不存在时的退出码
report_lines.append("=== 测试 5: 文件不存在时的退出码 ===")
non_existent = "nonexistent_file_12345.json"
result = runner.invoke(app, ["desensitize-log", non_existent])
report_lines.append(f"尝试处理不存在的文件: {non_existent}")
report_lines.append(f"命令退出码: {result.exit_code}")
report_lines.append(f"错误信息: {result.stderr.strip() if result.stderr else '(无)'}")
exit_ok = result.exit_code == 1
report_lines.append(f"退出码测试: {'✅ 通过' if exit_ok else '❌ 失败'}")
report_lines.append("")
if not exit_ok:
    all_passed = False

# 测试 6: 失败不覆盖原文件
report_lines.append("=== 测试 6: 失败不覆盖原文件 ===")
original = '{"phone": "13812345678", "email": "test@example.com"}'
with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False, encoding='utf-8') as f:
    f.write(original)
    temp_file = f.name
try:
    with open(temp_file, 'r', encoding='utf-8') as f:
        before = f.read()
    report_lines.append(f"原文件内容: {before}")
    bad_output = os.path.join(tempfile.gettempdir(), 'nonexistent_dir_12345', 'output.json')
    result = runner.invoke(app, ["desensitize-log", temp_file, "--output-file", bad_output])
    with open(temp_file, 'r', encoding='utf-8') as f:
        after = f.read()
    report_lines.append(f"尝试写入不存在的目录: {bad_output}")
    report_lines.append(f"命令退出码: {result.exit_code}")
    report_lines.append(f"处理后文件内容: {after}")
    failure_ok = result.exit_code == 1 and after == before
    report_lines.append(f"失败不覆盖测试: {'✅ 通过' if failure_ok else '❌ 失败'}")
finally:
    if os.path.exists(temp_file):
        try:
            os.unlink(temp_file)
        except:
            pass
report_lines.append("")
if not failure_ok:
    all_passed = False

# 汇总
report_lines.append("=" * 60)
report_lines.append("测试汇总")
report_lines.append("=" * 60)
report_lines.append(f"1. 手机号脱敏:          {'✅ 通过' if phone_ok else '❌ 失败'}")
report_lines.append(f"2. 邮箱脱敏:            {'✅ 通过' if email_ok else '❌ 失败'}")
report_lines.append(f"3. tracking_id 不被误伤: {'✅ 通过' if tracking_ok else '❌ 失败'}")
report_lines.append(f"4. 嵌套 JSON 脱敏:      {'✅ 通过' if nested_ok else '❌ 失败'}")
report_lines.append(f"5. 文件不存在退出码:    {'✅ 通过' if exit_ok else '❌ 失败'}")
report_lines.append(f"6. 失败不覆盖原文件:    {'✅ 通过' if failure_ok else '❌ 失败'}")
report_lines.append("=" * 60)
if all_passed:
    report_lines.append("所有测试通过！")
else:
    report_lines.append("部分测试失败！")
report_lines.append("=" * 60)

# 打印报告
print('\n'.join(report_lines))

# 同时也写入到一个文件
output_file = Path(__file__).parent / "final_report.txt"
with open(output_file, 'w', encoding='utf-8') as f:
    f.write('\n'.join(report_lines))

print(f"\n报告已保存到: {output_file.absolute()}")
