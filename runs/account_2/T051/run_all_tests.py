#!/usr/bin/env python
"""
统一运行入口脚本
运行所有真实生产测试，不使用 mock
"""

import sys
import os
import subprocess
import argparse
from pathlib import Path

BASE_DIR = Path(__file__).parent
TESTS_DIR = BASE_DIR / "tests"

TEST_FILES = {
    "signature": TESTS_DIR / "test_real_signature.py",
    "cert_rotation": TESTS_DIR / "test_cert_rotation.py",
    "callback": TESTS_DIR / "test_real_callback.py",
    "boundary": TESTS_DIR / "test_boundary_verification.py",
}

TEST_DESCRIPTIONS = {
    "signature": "真实生产验签测试 (HMAC, RSA-SHA256)",
    "cert_rotation": "证书轮换测试 (密钥切换、双密钥兼容)",
    "callback": "线上回调验证测试 (完整认证流程)",
    "boundary": "边界验证测试 (空值、超时、篡改检测)",
}


def run_test(test_name: str, test_file: Path) -> tuple:
    print("\n" + "=" * 60)
    print(f"运行测试: {test_name}")
    print(f"描述: {TEST_DESCRIPTIONS.get(test_name, '')}")
    print("=" * 60)
    
    if not test_file.exists():
        print(f"  错误: 测试文件不存在: {test_file}")
        return False, f"测试文件不存在: {test_file}"
    
    try:
        result = subprocess.run(
            [sys.executable, str(test_file)],
            cwd=str(BASE_DIR),
            capture_output=True,
            text=True,
            timeout=300,
        )
        
        print(result.stdout)
        if result.stderr:
            print("\n标准错误输出:")
            print(result.stderr)
        
        if result.returncode == 0:
            print(f"\n  ✓ 测试通过: {test_name}")
            return True, None
        else:
            print(f"\n  ✗ 测试失败: {test_name} (返回码: {result.returncode})")
            return False, f"返回码: {result.returncode}"
            
    except subprocess.TimeoutExpired:
        print(f"\n  ✗ 测试超时: {test_name}")
        return False, "超时"
    except Exception as e:
        print(f"\n  ✗ 测试执行出错: {test_name}")
        print(f"    错误: {str(e)}")
        return False, str(e)


def list_tests():
    print("\n可用的测试:")
    print("-" * 60)
    for name, desc in TEST_DESCRIPTIONS.items():
        print(f"  {name}: {desc}")
    print("\n运行方式:")
    print("  python run_all_tests.py          # 运行所有测试")
    print("  python run_all_tests.py <name>   # 运行指定测试")
    print("  python run_all_tests.py --list   # 列出所有测试")


def main():
    parser = argparse.ArgumentParser(
        description="运行真实生产测试（不使用 mock）",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
示例:
  python run_all_tests.py              # 运行所有测试
  python run_all_tests.py signature    # 只运行签名测试
  python run_all_tests.py callback boundary  # 运行多个指定测试
        """
    )
    parser.add_argument(
        "tests",
        nargs="*",
        help="指定要运行的测试名称（不指定则运行所有）",
    )
    parser.add_argument(
        "-l", "--list",
        action="store_true",
        help="列出所有可用的测试",
    )
    parser.add_argument(
        "-v", "--verbose",
        action="store_true",
        help="显示详细输出",
    )
    
    args = parser.parse_args()
    
    if args.list:
        list_tests()
        return 0
    
    tests_to_run = []
    if args.tests:
        for test_name in args.tests:
            if test_name not in TEST_FILES:
                print(f"错误: 未知的测试名称: {test_name}")
                list_tests()
                return 1
            tests_to_run.append((test_name, TEST_FILES[test_name]))
    else:
        tests_to_run = list(TEST_FILES.items())
    
    print("=" * 60)
    print("统一身份认证测试套件")
    print("=" * 60)
    print(f"\n即将运行 {len(tests_to_run)} 个测试:")
    for name, _ in tests_to_run:
        print(f"  - {name}: {TEST_DESCRIPTIONS.get(name, '')}")
    print("\n注意: 所有测试不使用 mock，使用真实实现")
    print("      RSA 测试需要安装 cryptography 库\n")
    
    input("按 Enter 键开始测试...")
    
    results = {}
    all_passed = True
    
    for test_name, test_file in tests_to_run:
        passed, error = run_test(test_name, test_file)
        results[test_name] = {
            "passed": passed,
            "error": error,
        }
        if not passed:
            all_passed = False
    
    print("\n" + "=" * 60)
    print("测试结果汇总")
    print("=" * 60)
    
    passed_count = sum(1 for r in results.values() if r["passed"])
    failed_count = len(results) - passed_count
    
    print(f"\n总计: {len(results)} 个测试")
    print(f"通过: {passed_count}")
    print(f"失败: {failed_count}")
    
    if failed_count > 0:
        print("\n失败的测试:")
        for name, result in results.items():
            if not result["passed"]:
                print(f"  ✗ {name}: {result['error'] or '未知错误'}")
    else:
        print("\n  ✓ 所有测试通过！")
    
    print("\n" + "=" * 60)
    
    if all_passed:
        print("测试完成，所有测试通过！")
        return 0
    else:
        print(f"测试完成，有 {failed_count} 个测试失败。")
        return 1


if __name__ == "__main__":
    sys.exit(main())
