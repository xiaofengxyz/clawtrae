#!/usr/bin/env python3
print("=== 开始测试 ===")

import sys
print(f"Python 版本: {sys.version}")

from pathlib import Path
print("\n--- 导入模块 ---")

from config import Config
print("✓ 导入 Config 成功")

from app import (
    load_events,
    DataLoadError,
    aggregate_by_day_utc,
    aggregate_by_day_local,
    run_pipeline
)
print("✓ 导入 app 模块成功")

print("\n--- 加载配置 ---")
config = Config()
print(f"✓ 配置加载成功: {config}")

print("\n--- 加载数据 ---")
events_path = config.get_events_path()
print(f"数据文件路径: {events_path}")
print(f"文件是否存在: {events_path.exists()}")

df = load_events(events_path)
print(f"✓ 数据加载成功: {len(df)} 行")
print(df.head())

print("\n--- 时区聚合测试 ---")
print("\n按 UTC 聚合:")
agg_utc = aggregate_by_day_utc(df)
print(agg_utc)

print("\n按 Asia/Shanghai 聚合:")
agg_local = aggregate_by_day_local(df, tz="Asia/Shanghai")
print(agg_local)

print("\n--- 异常处理测试 ---")
print("\n测试不存在文件:")
try:
    load_events(Path("nonexistent.csv"))
    print("❌ 应该抛出异常")
except DataLoadError as e:
    print(f"✓ 正确抛出异常: {e}")

print("\n=== 测试完成 ===")
