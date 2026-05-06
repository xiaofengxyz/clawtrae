import { DispatchOrder, Carrier, Warehouse, AuditEvent, Notification } from '../types';

export const createMockDispatchOrder = (overrides: Partial<DispatchOrder> = {}): DispatchOrder => {
  const now = new Date();
  return {
    id: `order-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    orderNo: `DO${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}000001`,
    status: 'pending',
    priority: 'medium',
    warehouseId: 'wh-001',
    warehouseName: '华东仓库',
    carrierId: null,
    carrierName: null,
    origin: '上海市浦东新区',
    destination: '深圳市南山区',
    estimatedDepartureTime: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
    estimatedArrivalTime: new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000).toISOString(),
    actualDepartureTime: null,
    actualArrivalTime: null,
    items: [
      {
        sku: 'SKU00001',
        name: '电子产品',
        quantity: 10,
        unit: '件',
      },
    ],
    totalWeight: 100,
    totalVolume: 10,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    createdBy: '系统管理员',
    assignedBy: null,
    remark: null,
    ...overrides,
  };
};

export const createMockCarrier = (overrides: Partial<Carrier> = {}): Carrier => ({
  id: `car-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
  name: '测试承运商',
  code: 'TEST',
  type: 'express',
  ...overrides,
});

export const createMockWarehouse = (overrides: Partial<Warehouse> = {}): Warehouse => ({
  id: `wh-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
  name: '测试仓库',
  code: 'WH-TEST',
  location: '测试地址',
  ...overrides,
});

export const createMockAuditEvent = (overrides: Partial<AuditEvent> = {}): AuditEvent => {
  const now = new Date();
  return {
    id: `audit-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    entityType: 'dispatch_order',
    entityId: 'order-0001',
    action: 'create',
    description: '创建调度单',
    operator: '测试用户',
    operatorId: 'user-001',
    timestamp: now.toISOString(),
    details: {},
    ipAddress: '127.0.0.1',
    ...overrides,
  };
};

export const createMockNotification = (overrides: Partial<Omit<Notification, 'id' | 'timestamp' | 'read'>> = {}): Omit<Notification, 'id' | 'timestamp' | 'read'> => ({
  type: 'info',
  title: '测试通知',
  message: '这是一条测试通知消息',
  ...overrides,
});

export const mockFetch = (response: unknown, ok = true) => {
  global.fetch = vi.fn().mockResolvedValue({
    ok,
    json: () => Promise.resolve(response),
    headers: {
      get: () => 'test-request-id',
    },
  }) as unknown as typeof fetch;
};

export const mockFetchError = (status = 500, message = 'Server Error') => {
  global.fetch = vi.fn().mockResolvedValue({
    ok: false,
    status,
    statusText: message,
  }) as unknown as typeof fetch;
};

export const mockTimeZone = (timeZone: string) => {
  const originalDateTimeFormat = Intl.DateTimeFormat;
  vi.spyOn(Intl, 'DateTimeFormat').mockImplementation((_, options) => {
    return new originalDateTimeFormat('en-US', { ...options, timeZone });
  });
};

export const mockDate = (date: Date) => {
  vi.useFakeTimers();
  vi.setSystemTime(date);
};

export const restoreDate = () => {
  vi.useRealTimers();
};
