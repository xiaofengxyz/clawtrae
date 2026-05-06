#!/usr/bin/env python
from data_layer import generate_sample_fulfillment_data
from computation_layer import detect_anomaly_tiered, detect_anomaly_zscore
from visualization_layer import create_empty_figure
import pandas as pd

print('✅ 数据层导入成功')
df = generate_sample_fulfillment_data(days=5)
print(f'✅ 生成样本数据: {len(df)} 条记录')

print('✅ 计算层导入成功')
result = detect_anomaly_tiered(0.15, 1000)
print(f'✅ 分层阈值检测: is_anomaly={result.is_anomaly}, explanation={result.explanation}')

result2 = detect_anomaly_zscore(0.1, 0.05, 0.02)
print(f'✅ Z-score检测: is_anomaly={result2.is_anomaly}')

print('✅ 可视化层导入成功')
fig = create_empty_figure('测试')
print(f'✅ 创建空图表: {len(fig.data)} 个轨迹')

print('\n🎉 所有模块测试通过！')
