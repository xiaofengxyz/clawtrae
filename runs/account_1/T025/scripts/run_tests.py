import subprocess
import sys
from pathlib import Path


def main():
    project_root = Path(__file__).parent.parent
    test_dir = project_root / "tests"
    
    print("=" * 60)
    print("运行 Analytics Lab 测试套件")
    print("=" * 60)
    
    if not test_dir.exists():
        print(f"错误: 测试目录不存在: {test_dir}")
        return 1
    
    print(f"\n项目根目录: {project_root}")
    print(f"测试目录: {test_dir}")
    print("\n正在运行 pytest...\n")
    
    try:
        result = subprocess.run(
            [sys.executable, "-m", "pytest", str(test_dir), "-v", "--tb=short"],
            cwd=str(project_root),
            capture_output=False
        )
        return result.returncode
    except FileNotFoundError:
        print("错误: 未找到 pytest。请先安装开发依赖:")
        print("  pip install -e '.[dev]'")
        return 1
    except Exception as e:
        print(f"运行测试时发生错误: {e}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
