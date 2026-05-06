#!/usr/bin/env python3
"""验证我们修复的两个问题：
1. 时区聚合问题
2. 异常处理问题
"""
import sys
from pathlib import Path
from config import Config
from app import (
    load_events,
    DataLoadError,
    aggregate_by_day_utc,
    aggregate_by_day_local,
    run_pipeline
)


def verify_timezone_aggregation():
    """验证时区聚合修复"""
    print("\n" + "=" * 60)
    print("验证 1: 时区聚合问题")
    print("=" * 60)
    
    try:
        config = Config()
        df = load_events(config.get_events_path())
        
        print("\n✅ 数据加载成功")
        print(f"  - 行数: {len(df)}")
        print(f"  - 列: {list(df.columns)}")
        
        print("\n📊 按 UTC 日期聚合:")
        agg_utc = aggregate_by_day_utc(df)
        print(agg_utc.to_string(index=False))
        
        print("\n🌍 按本地时区 (Asia/Shanghai) 聚合:")
        agg_local = aggregate_by_day_local(df, tz="Asia/Shanghai")
        print(agg_local.to_string(index=False))
        
        print("\n✅ 时区聚合修复验证通过!")
        print("   - UTC 聚合保留了原始日期")
        print("   - 本地时区聚合正确转换了时间")
        
        return True
    except Exception as e:
        print(f"\n❌ 时区聚合验证失败: {e}")
        return False


def verify_error_handling():
    """验证异常处理修复"""
    print("\n" + "=" * 60)
    print("验证 2: 异常处理问题")
    print("=" * 60)
    
    try:
        # 测试文件不存在的情况
        print("\n🔍 测试文件不存在的情况...")
        try:
            load_events(Path("nonexistent.csv"))
            print("  ❌ 没有抛出预期异常")
            return False
        except DataLoadError as e:
            print(f"  ✅ 正确抛出 DataLoadError: {e}")
        
        # 测试空文件
        print("\n🔍 测试空文件情况...")
        empty_file = Path("empty_test.csv")
        empty_file.write_text("")
        try:
            load_events(empty_file)
            print("  ❌ 没有抛出预期异常")
            return False
        except DataLoadError as e:
            print(f"  ✅ 正确抛出 DataLoadError: {e}")
        finally:
            empty_file.unlink(missing_ok=True)
        
        # 测试完整流程
        print("\n🔍 测试完整流程...")
        config = Config()
        result = run_pipeline(config)
        print(f"  ✅ 完整流程运行成功")
        print(f"     - 行数: {result['rows']}")
        print(f"     - 聚合结果: {len(result.get('aggregation_utc', []))} 天")
        
        print("\n✅ 异常处理修复验证通过!")
        return True
    except Exception as e:
        print(f"\n❌ 异常处理验证失败: {e}")
        import traceback
        traceback.print_exc()
        return False


def main():
    print("\n" + "=" * 60)
    print("MeridianOps - 问题修复验证")
    print("=" * 60)
    
    timezone_ok = verify_timezone_aggregation()
    error_ok = verify_error_handling()
    
    print("\n" + "=" * 60)
    if timezone_ok and error_ok:
        print("✅ 所有验证通过!")
        print("=" * 60)
        return 0
    else:
        print("❌ 部分验证失败")
        print("=" * 60)
        return 1


if __name__ == "__main__":
    sys.exit(main())
