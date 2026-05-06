#!/usr/bin/env python
"""这个脚本将直接验证我们的修复是否有效"""

import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import pandas as pd
import numpy as np
from datetime import datetime, timedelta

from data_layer import generate_sample_fulfillment_data
from computation_layer import (
    aggregate_by_dimension,
    detect_anomalies_with_context,
    detect_anomaly_tiered
)


def verify_issue1():
    """测试缺失承运商字段的情况"""
    print("\n" + "="*80)
    print("验证问题1：缺失字段时的处理")
    print("="*80)
    
    # 测试1: 生成完整数据并删除carrier列
    df_full = generate_sample_fulfillment_data(days=5)
    df_no_carrier = df_full.drop(columns=['carrier'])
    
    try:
        # 尝试按日期和仓库聚合
        df_agg = aggregate_by_dimension(df_no_carrier, ['date', 'warehouse'])
        print("✅ aggregate_by_dimension 正常运行")
        
        # 尝试检测异常
        df_result = detect_anomalies_with_context(df_agg, ['date', 'warehouse'], use_zscore=False)
        print("✅ detect_anomalies_with_context 正常运行")
        print(f"   结果行数: {len(df_result)}")
        print(f"   检测到异常数: {df_result['is_anomaly'].sum()}")
        
        return True
    except Exception as e:
        print(f"❌ 错误: {type(e).__name__}: {e}")
        import traceback
        traceback.print_exc()
        return False


def verify_issue2():
    """测试连续异常点标注"""
    print("\n" + "="*80)
    print("验证问题2：连续异常点标注")
    print("="*80)
    
    # 创建连续10天异常的数据
    dates = [datetime.now() - timedelta(days=i) for i in range(15)][::-1]
    records = []
    for date in dates:
        for warehouse in ['WH-1', 'WH-2']:
            for carrier in ['Carrier-1', 'Carrier-2']:
                total_orders = 1000
                # 最近10天是异常
                if (datetime.now() - date).days < 10:
                    late_rate = 0.25  # 高异常
                else:
                    late_rate = 0.05  # 正常
                records.append({
                    'date': date.date(),
                    'warehouse': warehouse,
                    'carrier': carrier,
                    'total_orders': total_orders,
                    'late_orders': int(total_orders * late_rate),
                    'on_time_orders': int(total_orders * (1 - late_rate)),
                    'late_rate': late_rate
                })
    
    df = pd.DataFrame(records)
    df_agg_date = aggregate_by_dimension(df, ['date'])
    df_result = detect_anomalies_with_context(df_agg_date, ['date'], use_zscore=False)
    
    anomalies = df_result[df_result['is_anomaly']]
    print(f"聚合后数据行数: {len(df_agg_date)}")
    print(f"检测到的异常点数: {len(anomalies)}")
    print(f"异常点日期: {[str(d) for d in anomalies['date'].tolist()]}")
    
    if len(anomalies) >= 8:  # 应该能检测到大部分连续异常
        print("✅ 连续异常点检测正常")
        return True
    else:
        print("❌ 连续异常点检测可能有问题")
        print("检测结果详情:")
        print(df_result[['date', 'late_rate', 'is_anomaly']])
        return False


def main():
    print("\n开始验证修复...")
    
    issue1_ok = verify_issue1()
    issue2_ok = verify_issue2()
    
    print("\n" + "="*80)
    print("验证总结:")
    print(f"  问题1修复: {'✅ 通过' if issue1_ok else '❌ 失败'}")
    print(f"  问题2修复: {'✅ 通过' if issue2_ok else '❌ 失败'}")
    
    if issue1_ok and issue2_ok:
        print("\n🎉 所有修复验证通过!")
        return 0
    else:
        print("\n⚠️  部分验证失败")
        return 1


if __name__ == "__main__":
    sys.exit(main())

