#!/usr/bin/env python3
import sys
import json
import tempfile
import os
from pathlib import Path

# 设置路径
project_dir = Path(__file__).parent
sys.path.insert(0, str(project_dir / "src"))

# 导入我们的模块
from cli import desensitize_string, process_log_content, app
from typer.testing import CliRunner

runner = CliRunner()

# 定义所有测试
def test_all():
    results = []
    
    # 测试 1: 手机号脱敏
    phone_test = {
        "name": "手机号脱敏",
        "passed": desensitize_string("我的手机号是13812345678") == "我的手机号是138****5678"
    }
    results.append(phone_test)
    
    # 测试 2: 邮箱脱敏
    email_test = {
        "name": "邮箱脱敏",
        "passed": desensitize_string("邮箱是test@example.com") == "邮箱是tes****@example.com"
    }
    results.append(email_test)
    
    # 测试 3: tracking_id 不被误伤
    tracking_test = {
        "name": "tracking_id 不被误伤",
        "passed": desensitize_string("tracking_13812345678") == "tracking_13812345678"
    }
    results.append(tracking_test)
    
    # 测试 4: 嵌套 JSON 脱敏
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
    nested_ok = (
        res_data["user"]["phone"] == "138****5678" and
        res_data["user"]["email"] == "zha****@test.com" and
        res_data["user"]["tracking_id"] == "track_123456789012" and
        res_data["user"]["contacts"][0]["phone"] == "139****4321"
    )
    nested_test = {"name": "嵌套 JSON 脱敏", "passed": nested_ok}
    results.append(nested_test)
    
    # 测试 5: 文件不存在时的退出码
    exit_test = {
        "name": "文件不存在退出码",
        "passed": runner.invoke(app, ["desensitize-log", "nonexistent.json"]).exit_code == 1
    }
    results.append(exit_test)
    
    # 测试 6: 失败不覆盖原文件
    original = '{"phone": "13812345678"}'
    with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False, encoding='utf-8') as f:
        f.write(original)
        temp_file = f.name
    try:
        with open(temp_file, 'r', encoding='utf-8') as f:
            before = f.read()
        bad_output = os.path.join(tempfile.gettempdir(), 'nonexistent', 'out.json')
        cmd_res = runner.invoke(app, ["desensitize-log", temp_file, "--output-file", bad_output])
        with open(temp_file, 'r', encoding='utf-8') as f:
            after = f.read()
        failure_ok = cmd_res.exit_code == 1 and after == before
    finally:
        if os.path.exists(temp_file):
            try:
                os.unlink(temp_file)
            except:
                pass
    failure_test = {"name": "失败不覆盖原文件", "passed": failure_ok}
    results.append(failure_test)
    
    return results

# 生成报告
def generate_report(results):
    report = []
    report.append("=" * 60)
    report.append("日志脱敏功能完整测试")
    report.append("=" * 60)
    report.append("")
    
    all_passed = True
    for i, test in enumerate(results, 1):
        status = "✅ 通过" if test["passed"] else "❌ 失败"
        report.append(f"{i}. {test['name']:25s} {status}")
        if not test["passed"]:
            all_passed = False
    
    report.append("")
    report.append("=" * 60)
    if all_passed:
        report.append("✅ 所有测试通过！")
    else:
        report.append("❌ 部分测试失败！")
    report.append("=" * 60)
    
    return "\n".join(report), all_passed

# 主程序
if __name__ == "__main__":
    test_results = test_all()
    report, all_passed = generate_report(test_results)
    
    # 保存报告到文件
    report_file = project_dir / "test_report_final.txt"
    with open(report_file, "w", encoding="utf-8") as f:
        f.write(report)
    
    # 也保存到一个备份文件
    backup_file = project_dir / "report_backup.txt"
    with open(backup_file, "w", encoding="utf-8") as f:
        f.write(report)
    
    print("测试完成！")
    print(f"报告已保存到: {report_file}")
    print("\n" + report)
    
    sys.exit(0 if all_passed else 1)
