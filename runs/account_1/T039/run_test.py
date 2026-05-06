#!/usr/bin/env python3
import sys
import os
import subprocess
from pathlib import Path

# 确保我们在正确的目录
script_dir = Path(__file__).parent
os.chdir(script_dir)

print("运行测试脚本...")

# 运行 final_test.py
result = subprocess.run(
    [sys.executable, str(script_dir / "final_test.py")],
    capture_output=True,
    text=True,
    cwd=str(script_dir)
)

print("\n=== 标准输出 ===")
print(result.stdout)

print("\n=== 标准错误 ===")
print(result.stderr)

print(f"\n=== 退出码: {result.returncode} ===")

# 检查输出文件
output_file = script_dir / "final_test_output.txt"
if output_file.exists():
    print(f"\n=== 测试结果文件内容 ({output_file}) ===")
    with open(output_file, 'r', encoding='utf-8') as f:
        print(f.read())
else:
    print(f"\n⚠️  输出文件不存在: {output_file}")
    print("\n当前目录内容:")
    for item in sorted(script_dir.iterdir()):
        print(f"  {'📁' if item.is_dir() else '📄'} {item.name}")

sys.exit(result.returncode)
