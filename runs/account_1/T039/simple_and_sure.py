#!/usr/bin/env python3
import sys
import json
import tempfile
import os
from pathlib import Path

# 设置路径
script_dir = Path(__file__).parent
sys.path.insert(0, str(script_dir / "src"))

# 导入我们的模块
from cli import desensitize_string, process_log_content, app
from typer.testing import CliRunner

runner = CliRunner()

# 准备输出列表
output = []

# 测试 1: 手机号脱敏
output.append("=== 测试 1: 手机号脱敏 ===")
test_input1 = "我的手机号是13812345678"
result1 = desensitize_string(test_input1)
expected1 = "我的手机号是138****5678"
output.append(f"输入: {test_input1}")
output.append(f"输出: {result1}")
output.append(f"结果: {'✅ 通过' if result1 == expected1 else '❌ 失败'}")
output.append("")

# 测试 2: 邮箱脱敏
output.append("=== 测试 2: 邮箱脱敏 ===")
test_input2 = "邮箱是test@example.com"
result2 = desensitize_string(test_input2)
expected2 = "邮箱是tes****@example.com"
output.append(f"输入: {test_input2}")
output.append(f"输出: {result2}")
output.append(f"结果: {'✅ 通过' if result2 == expected2 else '❌ 失败'}")
output.append("")

# 测试 3: tracking_id 不被误伤
output.append("=== 测试 3: tracking_id 不被误伤 ===")
test_input3 = "tracking_13812345678"
result3 = desensitize_string(test_input3)
expected3 = "tracking_13812345678"
output.append(f"输入: {test_input3}")
output.append(f"输出: {result3}")
output.append(f"结果: {'✅ 通过' if result3 == expected3 else '❌ 失败'}")
output.append("")

# 测试 4: 嵌套 JSON 脱敏
output.append("=== 测试 4: 嵌套 JSON 脱敏 ===")
test_data = {
    "user": {
        "phone": "13812345678",
        "email": "zhangsan@test.com",
        "tracking_id": "track_123456789012",
        "contacts": [{"phone": "13987654321"}]
    }
}
content = json.dumps(test_data, ensure_ascii=False)
processed = process_log_content(content)
res_data = json.loads(processed)
output.append(f"原始 JSON: {json.dumps(test_data, ensure_ascii=False)}")
output.append(f"处理结果: {json.dumps(res_data, ensure_ascii=False)}")
nested_ok = (
    res_data["user"]["phone"] == "138****5678" and
    res_data["user"]["email"] == "zha****@test.com" and
    res_data["user"]["tracking_id"] == "track_123456789012" and
    res_data["user"]["contacts"][0]["phone"] == "139****4321"
)
output.append(f"结果: {'✅ 通过' if nested_ok else '❌ 失败'}")
output.append("")

# 测试 5: 文件不存在时的退出码
output.append("=== 测试 5: 文件不存在时的退出码 ===")
non_existent = "non_existent_file_12345.json"
result5 = runner.invoke(app, ["desensitize-log", non_existent])
output.append(f"尝试处理不存在的文件: {non_existent}")
output.append(f"退出码: {result5.exit_code}")
output.append(f"结果: {'✅ 通过' if result5.exit_code == 1 else '❌ 失败'}")
output.append("")

# 测试 6: 失败不覆盖原文件
output.append("=== 测试 6: 失败不覆盖原文件 ===")
original = '{"phone": "13812345678"}'
with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False, encoding='utf-8') as f:
    f.write(original)
    temp_file = f.name
try:
    with open(temp_file, 'r', encoding='utf-8') as f:
        before = f.read()
    bad_output = os.path.join(tempfile.gettempdir(), 'nonexistent_dir', 'out.json')
    result6 = runner.invoke(app, ["desensitize-log", temp_file, "--output-file", bad_output])
    with open(temp_file, 'r', encoding='utf-8') as f:
        after = f.read()
    failure_ok = result6.exit_code == 1 and after == before
    output.append(f"原文件内容: {before}")
    output.append(f"处理后文件内容: {after}")
    output.append(f"结果: {'✅ 通过' if failure_ok else '❌ 失败'}")
finally:
    if os.path.exists(temp_file):
        try:
            os.unlink(temp_file)
        except:
            pass
output.append("")

# 汇总
output.append("=" * 60)
output.append("测试汇总")
output.append("=" * 60)
all_passed = (
    result1 == expected1 and
    result2 == expected2 and
    result3 == expected3 and
    nested_ok and
    result5.exit_code == 1 and
    failure_ok
)
if all_passed:
    output.append("✅ 所有测试通过！")
else:
    output.append("❌ 部分测试失败！")
output.append("=" * 60)

# 写入输出文件
output_file = script_dir / "simple_test_output.txt"
with open(output_file, 'w', encoding='utf-8') as f:
    f.write('\n'.join(output))

print(f"测试完成！输出文件: {output_file.absolute()}")
print("=" * 60)
print('\n'.join(output))
