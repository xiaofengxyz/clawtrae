#!/usr/bin/env python3
import sys
from pathlib import Path

def log(msg):
    print(msg)
    with open('test_output.log', 'a', encoding='utf-8') as f:
        f.write(msg + '\n')

log("=== 开始测试 ===")

try:
    from config import Config
    log("✓ 导入 Config 成功")
    
    from app import (
        load_events,
        DataLoadError,
        aggregate_by_day_utc,
        aggregate_by_day_local,
        run_pipeline
    )
    log("✓ 导入 app 模块成功")
    
    config = Config()
    log(f"✓ 配置加载成功: {config}")
    
    events_path = config.get_events_path()
    log(f"数据文件路径: {events_path}")
    log(f"文件是否存在: {events_path.exists()}")
    
    df = load_events(events_path)
    log(f"✓ 数据加载成功: {len(df)} 行")
    log(str(df.head()))
    
    log("\n--- 时区聚合测试 ---")
    log("\n按 UTC 聚合:")
    agg_utc = aggregate_by_day_utc(df)
    log(str(agg_utc))
    
    log("\n按 Asia/Shanghai 聚合:")
    agg_local = aggregate_by_day_local(df, tz="Asia/Shanghai")
    log(str(agg_local))
    
    log("\n--- 异常处理测试 ---")
    log("\n测试不存在文件:")
    try:
        load_events(Path("nonexistent.csv"))
        log("❌ 应该抛出异常")
    except DataLoadError as e:
        log(f"✓ 正确抛出异常: {e}")
    
    log("\n--- 完整流程测试 ---")
    result = run_pipeline(config)
    log(f"✓ 完整流程运行成功")
    log(f"  - 行数: {result['rows']}")
    log(f"  - 聚合结果 (UTC): {len(result.get('aggregation_utc', []))} 天")
    log(f"  - 聚合结果 (本地): {len(result.get('aggregation_local', []))} 天")
    
    log("\n=== 所有测试通过! ===")
    
except Exception as e:
    log(f"\n❌ 测试失败: {e}")
    import traceback
    log(traceback.format_exc())
    sys.exit(1)
