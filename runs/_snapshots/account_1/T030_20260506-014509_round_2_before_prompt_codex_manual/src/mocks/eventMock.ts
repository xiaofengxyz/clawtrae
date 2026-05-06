import {
  Event,
  EventType,
  EventPriority,
  EventStatus,
  DelayedOrderEvent,
  InventoryAlertEvent,
  CSEscalationEvent,
  EventFilter,
  EventStats,
} from '../types/events';

const randomId = (): string => Math.random().toString(36).substring(2, 11);

const randomFromArray = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

const randomNumber = (min: number, max: number): number =>
  Math.floor(Math.random() * (max - min + 1)) + min;

const warehouses = [
  { id: 'WH-001', name: '华东仓库' },
  { id: 'WH-002', name: '华北仓库' },
  { id: 'WH-003', name: '华南仓库' },
  { id: 'WH-004', name: '西南仓库' },
];

const products = [
  { sku: 'PRD-001', name: '智能手表' },
  { sku: 'PRD-002', name: '无线耳机' },
  { sku: 'PRD-003', name: '蓝牙音箱' },
  { sku: 'PRD-004', name: '移动电源' },
  { sku: 'PRD-005', name: '手机充电器' },
  { sku: 'PRD-006', name: '笔记本支架' },
  { sku: 'PRD-007', name: '机械键盘' },
  { sku: 'PRD-008', name: '游戏鼠标' },
];

const customers = [
  '张三', '李四', '王五', '赵六', '钱七', '孙八', '周九', '吴十',
  '郑一', '冯二', '陈三', '褚四', '卫五', '蒋六', '沈七', '韩八',
];

const agents = [
  { id: 'AGT-001', name: '客服小王' },
  { id: 'AGT-002', name: '客服小李' },
  { id: 'AGT-003', name: '客服小张' },
  { id: 'AGT-004', name: '客服小刘' },
];

const teams = [
  { id: 'TEAM-001', name: '高级客服组' },
  { id: 'TEAM-002', name: '技术支持组' },
  { id: 'TEAM-003', name: '客户关系组' },
];

const delayReasons = [
  '仓库库存不足',
  '物流延迟',
  '恶劣天气影响',
  '节假日配送延误',
  '地址信息不完整',
  '系统处理延迟',
];

const escalationReasons = [
  '客户要求退款',
  '商品质量问题',
  '配送时间过长',
  '客服无法解决',
  '涉及大额订单',
  'VIP客户诉求',
];

const generateDelayedOrderEvent = (): DelayedOrderEvent => {
  const warehouse = randomFromArray(warehouses);
  const delayMinutes = randomNumber(30, 240);
  const now = new Date();
  const expectedTime = new Date(now.getTime() - delayMinutes * 60000 - randomNumber(30, 120) * 60000);
  const actualTime = new Date(now.getTime() - randomNumber(5, 30) * 60000);

  const itemCount = randomNumber(1, 3);
  const items = Array.from({ length: itemCount }, () => {
    const product = randomFromArray(products);
    return {
      sku: product.sku,
      name: product.name,
      quantity: randomNumber(1, 5),
    };
  });

  return {
    id: `EVT-${randomId()}`,
    type: EventType.DELAYED_ORDER,
    priority: randomFromArray([EventPriority.MEDIUM, EventPriority.HIGH, EventPriority.CRITICAL]),
    status: EventStatus.ACTIVE,
    createdAt: new Date(),
    updatedAt: new Date(),
    orderId: `ORD-${randomNumber(10000, 99999)}`,
    orderNumber: `ORDER-${randomNumber(100000, 999999)}`,
    customerName: randomFromArray(customers),
    expectedDeliveryTime: expectedTime,
    actualDeliveryTime: actualTime,
    delayMinutes,
    delayReason: randomFromArray(delayReasons),
    warehouseId: warehouse.id,
    warehouseName: warehouse.name,
    items,
  };
};

const generateInventoryAlertEvent = (): InventoryAlertEvent => {
  const warehouse = randomFromArray(warehouses);
  const product = randomFromArray(products);
  const threshold = randomNumber(5, 20);
  const currentStock = randomNumber(0, threshold - 1);

  return {
    id: `EVT-${randomId()}`,
    type: EventType.INVENTORY_ALERT,
    priority: currentStock === 0 ? EventPriority.CRITICAL : randomFromArray([EventPriority.HIGH, EventPriority.MEDIUM]),
    status: EventStatus.ACTIVE,
    createdAt: new Date(),
    updatedAt: new Date(),
    sku: product.sku,
    productName: product.name,
    warehouseId: warehouse.id,
    warehouseName: warehouse.name,
    currentStock,
    threshold,
    reorderPoint: threshold + randomNumber(5, 15),
    reorderQuantity: randomNumber(50, 200),
    supplierId: `SUP-${randomNumber(100, 999)}`,
    supplierName: `供应商${randomFromArray(['A', 'B', 'C', 'D'])}`,
    lastRestockDate: new Date(Date.now() - randomNumber(1, 30) * 24 * 60 * 60 * 1000),
    nextExpectedDelivery: new Date(Date.now() + randomNumber(1, 7) * 24 * 60 * 60 * 1000),
  };
};

const generateCSEscalationEvent = (): CSEscalationEvent => {
  const agent = randomFromArray(agents);
  const team = randomFromArray(teams);
  const customer = randomFromArray(customers);

  return {
    id: `EVT-${randomId()}`,
    type: EventType.CS_ESCALATION,
    priority: randomFromArray([EventPriority.HIGH, EventPriority.CRITICAL]),
    status: EventStatus.ACTIVE,
    createdAt: new Date(),
    updatedAt: new Date(),
    ticketId: `TKT-${randomNumber(10000, 99999)}`,
    ticketNumber: `T-${randomNumber(1000000, 9999999)}`,
    customerName: customer,
    customerEmail: `${customer.toLowerCase().replace(/\s/g, '')}@example.com`,
    customerPhone: `1${randomNumber(30, 99)}${randomNumber(10000000, 99999999)}`,
    subject: randomFromArray([
      '订单退款申请',
      '商品质量投诉',
      '配送延迟投诉',
      'VIP客户特殊需求',
      '订单取消申请',
      '售后服务请求',
    ]),
    description: '客户对订单处理结果不满意，需要升级处理。',
    initialAgentId: agent.id,
    initialAgentName: agent.name,
    escalationReason: randomFromArray(escalationReasons),
    escalationLevel: randomNumber(1, 3),
    assignedTeamId: team.id,
    assignedTeamName: team.name,
    responseDeadline: new Date(Date.now() + randomNumber(1, 24) * 60 * 60 * 1000),
    relatedOrderId: Math.random() > 0.5 ? `ORD-${randomNumber(10000, 99999)}` : undefined,
  };
};

export const generateMockEvent = (eventType?: EventType): Event => {
  const type = eventType || randomFromArray([
    EventType.DELAYED_ORDER,
    EventType.INVENTORY_ALERT,
    EventType.CS_ESCALATION,
  ]);

  switch (type) {
    case EventType.DELAYED_ORDER:
      return generateDelayedOrderEvent();
    case EventType.INVENTORY_ALERT:
      return generateInventoryAlertEvent();
    case EventType.CS_ESCALATION:
      return generateCSEscalationEvent();
  }
};

export const generateMockEvents = (count: number): Event[] => {
  return Array.from({ length: count }, () => generateMockEvent());
};

export const filterEvents = (events: Event[], filter?: EventFilter): Event[] => {
  if (!filter) return events;

  return events.filter((event) => {
    if (filter.types && !filter.types.includes(event.type)) return false;
    if (filter.priorities && !filter.priorities.includes(event.priority)) return false;
    if (filter.statuses && !filter.statuses.includes(event.status)) return false;
    if (filter.startDate && event.createdAt < filter.startDate) return false;
    if (filter.endDate && event.createdAt > filter.endDate) return false;

    if (filter.searchTerm) {
      const searchLower = filter.searchTerm.toLowerCase();
      const searchableFields = (() => {
        switch (event.type) {
          case EventType.DELAYED_ORDER:
            return [event.orderNumber, event.customerName, event.warehouseName, event.delayReason];
          case EventType.INVENTORY_ALERT:
            return [event.sku, event.productName, event.warehouseName, event.supplierName || ''];
          case EventType.CS_ESCALATION:
            return [event.ticketNumber, event.customerName, event.subject, event.assignedTeamName, event.initialAgentName];
        }
      })();

      const hasMatch = searchableFields.some((field) =>
        field.toLowerCase().includes(searchLower)
      );
      if (!hasMatch) return false;
    }

    return true;
  });
};

export const calculateStats = (events: Event[]): EventStats => {
  const stats: EventStats = {
    total: events.length,
    byType: {
      [EventType.DELAYED_ORDER]: 0,
      [EventType.INVENTORY_ALERT]: 0,
      [EventType.CS_ESCALATION]: 0,
    },
    byPriority: {
      [EventPriority.LOW]: 0,
      [EventPriority.MEDIUM]: 0,
      [EventPriority.HIGH]: 0,
      [EventPriority.CRITICAL]: 0,
    },
    byStatus: {
      [EventStatus.ACTIVE]: 0,
      [EventStatus.ACKNOWLEDGED]: 0,
      [EventStatus.RESOLVED]: 0,
      [EventStatus.DISMISSED]: 0,
    },
    newToday: 0,
    resolvedToday: 0,
  };

  const today = new Date();
  const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  events.forEach((event) => {
    stats.byType[event.type]++;
    stats.byPriority[event.priority]++;
    stats.byStatus[event.status]++;

    if (event.createdAt >= startOfDay) {
      stats.newToday++;
    }

    if (event.status === EventStatus.RESOLVED && event.resolvedAt && event.resolvedAt >= startOfDay) {
      stats.resolvedToday++;
    }
  });

  const resolvedEvents = events.filter((e) => e.status === EventStatus.RESOLVED && e.resolvedAt);
  if (resolvedEvents.length > 0) {
    const totalResolutionTime = resolvedEvents.reduce((sum, event) => {
      const resolutionTime = (event.resolvedAt!.getTime() - event.createdAt.getTime()) / 60000;
      return sum + resolutionTime;
    }, 0);
    stats.avgResolutionTimeMinutes = Math.round(totalResolutionTime / resolvedEvents.length);
  }

  return stats;
};

export class MockEventService {
  private events: Event[] = [];
  private subscribers: Set<(events: Event[]) => void> = new Set();
  private intervalId: NodeJS.Timeout | null = null;
  private isRunning: boolean = false;

  constructor(initialEventCount: number = 20) {
    this.events = generateMockEvents(initialEventCount);
  }

  start(refreshIntervalMs: number = 5000): void {
    if (this.isRunning) return;

    this.isRunning = true;
    this.intervalId = setInterval(() => {
      this.addNewEvent();
      this.notifySubscribers();
    }, refreshIntervalMs);
  }

  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.isRunning = false;
  }

  private addNewEvent(): void {
    const newEvent = generateMockEvent();
    this.events.unshift(newEvent);
  }

  subscribe(callback: (events: Event[]) => void): () => void {
    this.subscribers.add(callback);
    callback(this.events);

    return () => {
      this.subscribers.delete(callback);
    };
  }

  private notifySubscribers(): void {
    this.subscribers.forEach((callback) => callback(this.events));
  }

  getEvents(filter?: EventFilter): Event[] {
    return filterEvents(this.events, filter);
  }

  getEventById(id: string): Event | undefined {
    return this.events.find((event) => event.id === id);
  }

  acknowledgeEvent(id: string, userId: string): boolean {
    const event = this.getEventById(id);
    if (!event || event.status !== EventStatus.ACTIVE) return false;

    event.status = EventStatus.ACKNOWLEDGED;
    event.acknowledgedBy = userId;
    event.acknowledgedAt = new Date();
    event.updatedAt = new Date();

    this.notifySubscribers();
    return true;
  }

  resolveEvent(id: string, userId: string): boolean {
    const event = this.getEventById(id);
    if (!event || event.status === EventStatus.RESOLVED || event.status === EventStatus.DISMISSED) return false;

    event.status = EventStatus.RESOLVED;
    event.resolvedBy = userId;
    event.resolvedAt = new Date();
    event.updatedAt = new Date();

    this.notifySubscribers();
    return true;
  }

  dismissEvent(id: string, userId: string): boolean {
    const event = this.getEventById(id);
    if (!event || event.status === EventStatus.RESOLVED || event.status === EventStatus.DISMISSED) return false;

    event.status = EventStatus.DISMISSED;
    event.updatedAt = new Date();

    this.notifySubscribers();
    return true;
  }

  getStats(): EventStats {
    return calculateStats(this.events);
  }

  getIsRunning(): boolean {
    return this.isRunning;
  }
}
