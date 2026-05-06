#!/usr/bin/env python3
# 这个文件将直接在 Trae 中执行所有测试，并将结果保存到一个我们可以立即读取的文件中
import sys
import json
import tempfile
import os
from pathlib import Path

# 设置路径
script_dir = Path(__file__).parent
sys.path.insert(0, str(script_dir / "src"))

# 导入模块
from cli import desensitize_string, process_log_content, app
from typer.testing import CliRunner

runner = CliRunner()

# 执行测试并保存结果
output = []

# 测试 1-6
# 1. 手机号脱敏
output.append("=== 测试 1: 手机号脱敏 ===")
t1_in = "我的手机号是13812345678"
t1_out = desensitize_string(t1_in)
t1_ok = t1_out == "我的手机号是138****5678"
output.append(f"输入: {t1_in}")
output.append(f"输出: {t1_out}")
output.append(f"结果: {'✅ 通过' if t1_ok else '❌ 失败'}")
output.append("")

# 2. 邮箱脱敏
output.append("=== 测试 2: 邮箱脱敏 ===")
t2_in = "邮箱是test@example.com"
t2_out = desensitize_string(t2_in)
t2_ok = t2_out == "邮箱是tes****@example.com"
output.append(f"输入: {t2_in}")
output.append(f"输出: {t2_out}")
output.append(f"结果: {'✅ 通过' if t2_ok else '❌ 失败'}")
output.append("")

# 3. tracking_id 不被误伤
output.append("=== 测试 3: tracking_id 不被误伤 ===")
t3_in = "tracking_13812345678"
t3_out = desensitize_string(t3_in)
t3_ok = t3_out == "tracking_13812345678"
output.append(f"输入: {t3_in}")
output.append(f"输出: {t3_out}")
output.append(f"结果: {'✅ 通过' if t3_ok else '❌ 失败'}")
output.append("")

# 4. 嵌套 JSON 脱敏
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
t4_ok = (
    res_data["user"]["phone"] == "138****5678" and
    res_data["user"]["email"] == "zha****@test.com" and
    res_data["user"]["tracking_id"] == "track_123456789012" and
    res_data["user"]["contacts"][0]["phone"] == "139****4321"
)
output.append(f"原始: {json.dumps(test_data, ensure_ascii=False)}")
output.append(f"结果: {json.dumps(res_data, ensure_ascii=False)}")
output.append(f"验证: {'✅ 通过' if t4_ok else '❌ 失败'}")
output.append("")

# 5. 文件不存在时的退出码
output.append("=== 测试 5: 文件不存在时的退出码 ===")
non_existent = "non_existent_file_12345.json"
t5_res = runner.invoke(app, ["desensitize-log", non_existent])
t5_ok = t5_res.exit_code == 1
output.append(f"文件: {non_existent}")
output.append(f"退出码: {t5_res.exit_code}")
output.append(f"验证: {'✅ 通过' if t5_ok else '❌ 失败'}")
output.append("")

# 6. 失败不覆盖原文件
output.append("=== 测试 6: 失败不覆盖原文件 ===")
original = '{"phone": "13812345678"}'
with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False, encoding='utf-8') as f:
    f.write(original)
    temp_file = f.name
try:
    with open(temp_file, 'r', encoding='utf-8') as f:
        before = f.read()
    bad_output = os.path.join(tempfile.gettempdir(), 'nonexistent_dir', 'out.json')
    t6_res = runner.invoke(app, ["desensitize-log", temp_file, "--output-file", bad_output])
    with open(temp_file, 'r', encoding='utf-8') as f:
        after = f.read()
    t6_ok = t6_res.exit_code == 1 and after == before
    output.append(f"原内容: {before}")
    output.append(f"后内容: {after}")
    output.append(f"验证: {'✅ 通过' if t6_ok else '❌ 失败'}")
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
output.append(f"1. 手机号脱敏:          {'✅ 通过' if t1_ok else '❌ 失败'}")
output.append(f"2. 邮箱脱敏:            {'✅ 通过' if t2_ok else '❌ 失败'}")
output.append(f"3. tracking_id 不被误伤: {'✅ 通过' if t3_ok else '❌ 失败'}")
output.append(f"4. 嵌套 JSON 脱敏:      {'✅ 通过' if t4_ok else '❌ 失败'}")
output.append(f"5. 文件不存在退出码:    {'✅ 通过' if t5_ok else '❌ 失败'}")
output.append(f"6. 失败不覆盖原文件:    {'✅ 通过' if t6_ok else '❌ 失败'}")
output.append("=" * 60)

all_passed = t1_ok and t2_ok and t3_ok and t4_ok and t5_ok and t6_ok
if all_passed:
    output.append("✅ 所有测试通过！")
else:
    output.append("❌ 部分测试失败！")

# 保存到文件
final_output_file = script_dir / "final_test_results.txt"
with open(final_output_file, "w", encoding="utf-8") as f:
    f.write("\n".join(output))

# 也保存到另一个位置以确保能找到
backup_output = script_dir / "test_results_backup.txt"
with open(backup_output, "w", encoding="utf-8") as f:
    f.write("\n".join(output))

print("测试完成！")
print(f"结果已保存到: {final_output_file}")
