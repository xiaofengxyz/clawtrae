#!/usr/bin/env python
import pandas as pd
from datetime import datetime, timedelta
from computation_layer import detect_anomaly_tiered, get_tier_by_volume

print("测试分层阈值检测逻辑")
print("=" * 60)

test_cases = [
    (0.05, 1000, "正常-高容量"),
    (0.10, 1000, "警告-高容量"),
    (0.20, 1000, "严重-高容量"),
    (0.05, 300, "正常-中容量"),
    (0.12, 300, "警告-中容量"),
    (0.20, 300, "严重-中容量"),
    (0.05, 100, "正常-低容量"),
    (0.15, 100, "警告-低容量"),
    (0.22, 100, "严重-低容量"),
]

for late_rate, orders, desc in test_cases:
    result = detect_anomaly_tiered(late_rate, orders)
    tier = get_tier_by_volume(orders)
    print(f"{desc}: 延迟率={late_rate:.2%}, 订单量={orders}, 层级={tier}, 异常={result.is_anomaly}, 严重度={result.severity}")

print("\n" + "=" * 60)
print("测试检测多个点:")
dates = [datetime.now() - timedelta(days=i) for i in range(5)][::-1]
for date in dates:
    result = detect_anomaly_tiered(0.20, 1000)
    print(f"{date.date()}: 异常={result.is_anomaly}, 说明={result.explanation}")
