
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import pandas as pd
import numpy as np
from datetime import datetime, timedelta
import traceback


def log(message):
    print(message)
    with open("final_test_output.txt", "a", encoding="utf-8") as f:
        f.write(message + "\n")


def test_continuous_anomalies():
    log("\n" + "="*80)
    log("测试连续异常点检测")
    log("="*80)
    
    from data_layer import generate_sample_fulfillment_data
    from computation_layer import aggregate_by_dimension, detect_anomalies_with_context
    
    # 创建数据
    df_raw = generate_sample_fulfillment_data(days=30)
    df_time = aggregate_by_dimension(df_raw, ['date'])
    
    log(f"按日期聚合行数: {len(df_time)}")
    
    # 先尝试用 Z-score
    df_result_z = detect_anomalies_with_context(df_time, ['date'], df_raw, use_zscore=True)
    log(f"Z-score方法检测异常数: {df_result_z['is_anomaly'].sum()}")
    
    # 用分层阈值
    df_result_t = detect_anomalies_with_context(df_time, ['date'], df_raw, use_zscore=False)
    log(f"分层阈值方法检测异常数: {df_result_t['is_anomaly'].sum()}")
    
    anomalies_t = df_result_t[df_result_t['is_anomaly']]
    log(f"分层阈值检测到的异常日期: {[str(d) for d in anomalies_t['date'].tolist()]}")
    
    # 检查结果
    if len(anomalies_t) > 0:
        log("✅ 成功检测到异常")
        return True
    else:
        log("❌ 未检测到异常，可能存在问题")
        return False


def test_missing_fields():
    log("\n" + "="*80)
    log("测试缺失字段的情况")
    log("="*80)
    
    from data_layer import generate_sample_fulfillment_data
    from computation_layer import aggregate_by_dimension, detect_anomalies_with_context
    
    df_full = generate_sample_fulfillment_data(days=5)
    log(f"完整数据列: {df_full.columns.tolist()}")
    
    # 测试按不同维度聚合和检测
    # 测试1: 只按 warehouse
    try:
        df_wh = aggregate_by_dimension(df_full, ['warehouse'])
        df_result_wh = detect_anomalies_with_context(df_wh, ['warehouse'], use_zscore=False)
        log("✅ 只按 warehouse 聚合和检测成功")
        log(f"   检测异常数: {df_result_wh['is_anomaly'].sum()}")
    except Exception as e:
        log(f"❌ 按 warehouse 检测失败: {e}")
        traceback.print_exc()
        return False
    
    # 测试2: 只按 carrier
    try:
        df_car = aggregate_by_dimension(df_full, ['carrier'])
        df_result_car = detect_anomalies_with_context(df_car, ['carrier'], use_zscore=False)
        log("✅ 只按 carrier 聚合和检测成功")
        log(f"   检测异常数: {df_result_car['is_anomaly'].sum()}")
    except Exception as e:
        log(f"❌ 按 carrier 检测失败: {e}")
        traceback.print_exc()
        return False
    
    return True


if __name__ == "__main__":
    # 清空输出文件
    open("final_test_output.txt", "w").close()
    
    log("开始最终测试...")
    
    ok1 = test_missing_fields()
    ok2 = test_continuous_anomalies()
    
    log("\n" + "="*80)
    log("最终结果:")
    log(f"缺失字段修复: {'✅ 通过' if ok1 else '❌ 失败'}")
    log(f"连续异常点修复: {'✅ 通过' if ok2 else '❌ 失败'}")
    
    if ok1 and ok2:
        log("\n🎉 所有测试通过！")
        sys.exit(0)
    else:
        log("\n⚠️ 部分测试失败")
        sys.exit(1)

