import { describe, it, assert } from 'node:test';
import { ColorUtils } from '../src/utils/ColorUtils';
import { DataGenerator } from '../src/utils/DataGenerator';
import { RackConfig } from '../src/types';
import { Color } from 'three';

describe('ColorUtils 测试', () => {
  it('应该正确转换十六进制到 RGB', () => {
    const rgb = ColorUtils.hexToRgb('#ff0000');
    assert.deepStrictEqual(rgb, { r: 255, g: 0, b: 0 });
  });

  it('应该正确转换 RGB 到十六进制', () => {
    const hex = ColorUtils.rgbToHex(255, 0, 0);
    assert.strictEqual(hex, '#ff0000');
  });

  it('应该正确插值颜色', () => {
    const color = ColorUtils.interpolateColor(0.5, 0, 1, 'greenToRed');
    assert.ok(color instanceof Color);
  });

  it('应该根据库存返回正确的颜色', () => {
    const emptyColor = ColorUtils.getInventoryColor(0, 10);
    assert.ok(emptyColor instanceof Color);
    
    const fullColor = ColorUtils.getInventoryColor(10, 10);
    assert.ok(fullColor instanceof Color);
  });
});

describe('DataGenerator 测试', () => {
  const rackConfig: RackConfig = {
    rowCount: 2,
    bayCount: 3,
    levelCount: 2,
    unitWidth: 2.5,
    unitDepth: 1.2,
    unitHeight: 1.5,
    gap: 0.8
  };

  it('应该生成正确数量的库位数据', () => {
    const locations = DataGenerator.generateLocationData(rackConfig);
    const expectedCount = rackConfig.rowCount * rackConfig.bayCount * rackConfig.levelCount;
    assert.strictEqual(locations.length, expectedCount);
  });

  it('生成的库位应该包含所有必需的字段', () => {
    const locations = DataGenerator.generateLocationData(rackConfig);
    const location = locations[0];
    
    assert.ok(location.id !== undefined);
    assert.ok(location.row !== undefined);
    assert.ok(location.bay !== undefined);
    assert.ok(location.level !== undefined);
    assert.ok(location.inventoryCount !== undefined);
    assert.ok(location.maxCapacity !== undefined);
    assert.ok(location.status !== undefined);
    assert.ok(location.lastUpdated !== undefined);
  });

  it('应该能够通过坐标查询库位', () => {
    const locations = DataGenerator.generateLocationData(rackConfig);
    const location = DataGenerator.getLocationByCoordinates(locations, 1, 1, 1);
    
    assert.ok(location !== undefined);
    assert.strictEqual(location?.row, 1);
    assert.strictEqual(location?.bay, 1);
    assert.strictEqual(location?.level, 1);
  });

  it('应该能够通过 ID 查询库位', () => {
    const locations = DataGenerator.generateLocationData(rackConfig);
    const firstLocation = locations[0];
    const foundLocation = DataGenerator.getLocationById(locations, firstLocation.id);
    
    assert.ok(foundLocation !== undefined);
    assert.strictEqual(foundLocation?.id, firstLocation.id);
  });

  it('应该正确计算库存利用率', () => {
    const locations = DataGenerator.generateLocationData(rackConfig);
    const utilization = DataGenerator.calculateUtilization(locations);
    
    assert.ok(utilization.total >= 0);
    assert.ok(utilization.total <= 1);
    assert.ok(Array.isArray(utilization.byRow));
    assert.ok(Array.isArray(utilization.byLevel));
  });

  it('状态字段应该是有效的枚举值', () => {
    const locations = DataGenerator.generateLocationData(rackConfig);
    const validStatuses = ['empty', 'partial', 'full', 'overloaded'];
    
    locations.forEach(location => {
      assert.ok(validStatuses.includes(location.status));
    });
  });

  it('库存数量应该是非负整数', () => {
    const locations = DataGenerator.generateLocationData(rackConfig);
    
    locations.forEach(location => {
      assert.ok(Number.isInteger(location.inventoryCount));
      assert.ok(location.inventoryCount >= 0);
      assert.ok(Number.isInteger(location.maxCapacity));
      assert.ok(location.maxCapacity > 0);
    });
  });
});

console.log('测试文件加载完成，可以运行 `npm run test` 执行测试');
