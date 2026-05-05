from app import IoTMonitoringApp, ErrorCode, DeviceStatus, AlertRuleType

print("Testing IoT Monitoring App...")

# 测试基本功能
app = IoTMonitoringApp()

# 测试创建设备
result = app.create_device('dev_001', 'Test Sensor')
print('Create device success:', result.success)
assert result.success == True

# 测试创建指标
result = app.create_metric('met_001', 'Temperature', 'dev_001', 'C')
print('Create metric success:', result.success)
assert result.success == True

# 测试创建告警规则
result = app.create_alert_rule('rule_001', 'High Temp', 'met_001', 'gt', 30.0)
print('Create alert rule success:', result.success)
assert result.success == True

# 测试添加指标数据
result = app.add_metric_data('met_001', 35.0)
print('Add metric data success:', result.success)
assert result.success == True

# 测试阈值刷新
result = app.refresh_threshold('rule_001')
print('Refresh threshold success:', result.success)
assert result.success == True
print('Is triggered:', result.data['is_triggered'])
assert result.data['is_triggered'] == True

# 测试离线断点
result = app.record_device_offline('dev_001')
print('Record offline success:', result.success)
assert result.success == True

result = app.get_offline_devices()
print('Offline devices count:', len(result.data) if result.success else 0)
assert len(result.data) == 1

result = app.restore_device_online('dev_001')
print('Restore online success:', result.success)
assert result.success == True

# 测试图表筛选
result = app.filter_metric_data('met_001')
print('Filter data success:', result.success)
assert result.success == True
print('Data count:', result.data['count'])
assert result.data['count'] == 1

# 测试数据聚合
for i in range(5):
    app.add_metric_data('met_001', 20.0 + i * 2.0)

result = app.aggregate_data('met_001', interval='1h')
print('Aggregate data success:', result.success)
assert result.success == True
print('Aggregation count:', len(result.data['aggregations']))

# 测试所有阈值类型
print('\nTesting all threshold types...')
test_cases = [
    ('gt', 35.0, 30.0, True),
    ('lt', 25.0, 30.0, True),
    ('gte', 30.0, 30.0, True),
    ('lte', 30.0, 30.0, True),
    ('eq', 30.0, 30.0, True),
    ('ne', 31.0, 30.0, True),
]

for i, (rule_type, value, threshold, expected) in enumerate(test_cases):
    rule_id = f'rule_{i}'
    result = app.create_alert_rule(rule_id, f'Test {rule_type}', 'met_001', rule_type, threshold)
    assert result.success == True
    
    app.add_metric_data('met_001', value)
    
    result = app.refresh_threshold(rule_id)
    assert result.success == True
    assert result.data['is_triggered'] == expected, f'Failed for {rule_type}: value={value}, threshold={threshold}, expected={expected}'
    
    print(f'  {rule_type}: value={value}, threshold={threshold} -> triggered={result.data["is_triggered"]} (expected {expected})')

print('\nAll tests passed!')
