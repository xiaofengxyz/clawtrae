#!/usr/bin/env python3
"""
完整的测试脚本，可以在命令行直接运行
测试覆盖：时间闭区间、dry-run 汇总、坏事件报告、退出码和进度输出
"""
import sys
import os
import json
import tempfile
import subprocess
from pathlib import Path


class TestRunner:
    def __init__(self):
        self.passed = 0
        self.failed = 0
        self.total = 0
        self.test_dir = Path(__file__).parent
        self.script_path = self.test_dir / "src" / "cli.py"

    def run_command(self, cmd):
        """运行命令并返回结果"""
        result = subprocess.run(
            [sys.executable, "-m", "src.cli"] + cmd,
            capture_output=True,
            text=True,
            cwd=self.test_dir
        )
        return result.returncode, result.stdout, result.stderr

    def assert_true(self, condition, msg):
        """断言条件为真"""
        self.total += 1
        if condition:
            self.passed += 1
            print(f"  ✓ {msg}")
        else:
            self.failed += 1
            print(f"  ✗ {msg}")

    def assert_equal(self, actual, expected, msg):
        """断言相等"""
        self.total += 1
        if actual == expected:
            self.passed += 1
            print(f"  ✓ {msg}")
        else:
            self.failed += 1
            print(f"  ✗ {msg}")
            print(f"    实际: {actual}")
            print(f"    期望: {expected}")

    def assert_contains(self, text, substring, msg):
        """断言文本包含子串"""
        self.total += 1
        if substring in text:
            self.passed += 1
            print(f"  ✓ {msg}")
        else:
            self.failed += 1
            print(f"  ✗ {msg}")
            print(f"    未找到: '{substring}'")

    def test_time_closed_interval(self):
        """测试1：时间闭区间 - 包含结束时间点的事件"""
        print("\n=== 测试1：时间闭区间 ===")
        
        # 使用现有的 test_issues.json
        test_file = self.test_dir / "test_issues.json"
        
        code, stdout, stderr = self.run_command([
            "replay", str(test_file),
            "--start", "2024-05-03T21:59:59Z",
            "--end", "2024-05-03T22:00:00Z",
            "--dry-run"
        ])
        
        self.assert_contains(stdout, "筛选后事件数: 2", "筛选后应为2个事件")
        self.assert_contains(stdout, "test_end_time_1", "应包含刚好在结束时间的事件")
        self.assert_contains(stdout, "test_end_time_2", "应包含结束时间前一秒的事件")
        self.assert_true("test_end_time_3" not in stdout, "不应包含结束时间后一秒的事件")

    def test_dry_run_summary(self):
        """测试2：dry-run 汇总 - 正确统计成功和失败"""
        print("\n=== 测试2：dry-run 汇总 ===")
        
        test_file = self.test_dir / "test_failures.json"
        
        code, stdout, stderr = self.run_command([
            "replay", str(test_file),
            "--dry-run"
        ])
        
        self.assert_contains(stdout, "总事件数: 4", "总事件数应为4")
        self.assert_contains(stdout, "筛选后事件数: 4", "筛选后事件数应为4")
        self.assert_contains(stdout, "已处理事件数: 4", "已处理事件数应为4")
        self.assert_contains(stdout, "成功: 2", "成功应为2")
        self.assert_contains(stdout, "失败: 2", "失败应为2")
        self.assert_equal(code, 4, "有失败事件时退出码应为4")

    def test_bad_event_report(self):
        """测试3：坏事件报告 - 生成失败事件报告"""
        print("\n=== 测试3：坏事件报告 ===")
        
        test_file = self.test_dir / "test_failures.json"
        
        with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False, encoding='utf-8') as f:
            report_path = Path(f.name)
        
        try:
            code, stdout, stderr = self.run_command([
                "replay", str(test_file),
                "--dry-run",
                "--report", str(report_path)
            ])
            
            self.assert_contains(stdout, "失败事件报告已保存到", "应提示报告已保存")
            self.assert_true(report_path.exists(), "报告文件应存在")
            
            with open(report_path, 'r', encoding='utf-8') as f:
                report_data = json.load(f)
            
            self.assert_equal(len(report_data), 2, "报告中应有2个失败事件")
            fail_ids = [e['event_id'] for e in report_data]
            self.assert_true("fail_001" in fail_ids, "报告应包含fail_001")
            self.assert_true("fail_002" in fail_ids, "报告应包含fail_002")
            
        finally:
            if report_path.exists():
                report_path.unlink()

    def test_exit_codes(self):
        """测试4：退出码 - 各种情况的退出码"""
        print("\n=== 测试4：退出码 ===")
        
        # 测试成功退出码
        success_events = [
            {
                "event_id": "success_001",
                "event_type": "success_event",
                "timestamp": "2024-05-01T00:00:00Z",
                "data": {"should_fail": False}
            }
        ]
        
        with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False, encoding='utf-8') as f:
            json.dump(success_events, f)
            temp_path = Path(f.name)
        
        try:
            code, stdout, stderr = self.run_command([
                "replay", str(temp_path), "--dry-run"
            ])
            self.assert_equal(code, 0, "成功时退出码应为0")
        finally:
            temp_path.unlink()
        
        # 测试失败退出码
        fail_events = [
            {
                "event_id": "fail_001",
                "event_type": "fail_event",
                "timestamp": "2024-05-01T00:00:00Z",
                "data": {"should_fail": True}
            }
        ]
        
        with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False, encoding='utf-8') as f:
            json.dump(fail_events, f)
            temp_path = Path(f.name)
        
        try:
            code, stdout, stderr = self.run_command([
                "replay", str(temp_path), "--dry-run"
            ])
            self.assert_equal(code, 4, "有失败事件时退出码应为4")
        finally:
            temp_path.unlink()
        
        # 测试文件不存在退出码
        code, stdout, stderr = self.run_command([
            "replay", "nonexistent_file.json", "--dry-run"
        ])
        self.assert_equal(code, 1, "文件不存在时退出码应为1")

    def test_progress_output(self):
        """测试5：进度输出 - 显示处理进度"""
        print("\n=== 测试5：进度输出 ===")
        
        test_file = self.test_dir / "sample_events.json"
        
        code, stdout, stderr = self.run_command([
            "replay", str(test_file), "--dry-run"
        ])
        
        self.assert_contains(stdout, "处理进度", "应显示处理进度")
        self.assert_contains(stdout, "100.0%", "应显示100%进度")

    def run_all_tests(self):
        """运行所有测试"""
        print("=" * 60)
        print("MeridianOps CLI 完整测试套件")
        print("=" * 60)
        print(f"测试文件: {self.script_path}")
        print()
        
        self.test_time_closed_interval()
        self.test_dry_run_summary()
        self.test_bad_event_report()
        self.test_exit_codes()
        self.test_progress_output()
        
        print()
        print("=" * 60)
        print("测试汇总")
        print("=" * 60)
        print(f"总计: {self.total}")
        print(f"通过: {self.passed}")
        print(f"失败: {self.failed}")
        print()
        
        if self.failed == 0:
            print("🎉 所有测试通过！")
            return 0
        else:
            print("❌ 部分测试失败！")
            return 1


if __name__ == "__main__":
    runner = TestRunner()
    exit_code = runner.run_all_tests()
    sys.exit(exit_code)
