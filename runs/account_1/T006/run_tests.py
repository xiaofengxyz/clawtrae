import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from tests.test_simulation import *
import pytest

if __name__ == '__main__':
    print("=" * 60)
    print("运行 pytest 测试...")
    print("=" * 60)
    
    result = pytest.main(['-v', 'tests/test_simulation.py', '--tb=short'])
    
    print()
    print("=" * 60)
    print("pytest 测试完成，退出码:", result)
    print("=" * 60)
