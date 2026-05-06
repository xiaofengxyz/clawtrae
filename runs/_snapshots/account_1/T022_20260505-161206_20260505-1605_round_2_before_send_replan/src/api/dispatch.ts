import { DispatchOrder, Warehouse, Carrier, AuditEvent } from '../types';
import { ApiResult, requestJson } from './client';

export type DispatchOrderListParams = {
  warehouseId?: string;
  carrierId?: string;
  status?: string;
  priority?: string;
  page?: number;
  pageSize?: number;
  search?: string;
};

export type DispatchOrderListResponse = {
  items: DispatchOrder[];
  total: number;
  page: number;
  pageSize: number;
};

export type ReassignDispatchParams = {
  orderId: string;
  newCarrierId: string;
  newCarrierName: string;
  remark?: string;
};

export type AuditEventListParams = {
  entityType?: string;
  entityId?: string;
  action?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
};

export type AuditEventListResponse = {
  items: AuditEvent[];
  total: number;
  page: number;
  pageSize: number;
};

export async function getDispatchOrders(
  params?: DispatchOrderListParams
): Promise<ApiResult<DispatchOrderListResponse>> {
  const searchParams = new URLSearchParams();
  if (params?.warehouseId) searchParams.append('warehouseId', params.warehouseId);
  if (params?.carrierId) searchParams.append('carrierId', params.carrierId);
  if (params?.status) searchParams.append('status', params.status);
  if (params?.priority) searchParams.append('priority', params.priority);
  if (params?.page) searchParams.append('page', params.page.toString());
  if (params?.pageSize) searchParams.append('pageSize', params.pageSize.toString());
  if (params?.search) searchParams.append('search', params.search);

  const queryString = searchParams.toString();
  const path = queryString ? `/api/dispatch-orders?${queryString}` : '/api/dispatch-orders';

  return requestJson<DispatchOrderListResponse>(path);
}

export async function getWarehouses(): Promise<ApiResult<Warehouse[]>> {
  return requestJson<Warehouse[]>('/api/warehouses');
}

export async function getCarriers(): Promise<ApiResult<Carrier[]>> {
  return requestJson<Carrier[]>('/api/carriers');
}

export async function reassignDispatchOrder(
  params: ReassignDispatchParams
): Promise<ApiResult<DispatchOrder>> {
  const response = await fetch(`/api/dispatch-orders/${params.orderId}/reassign`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      carrierId: params.newCarrierId,
      carrierName: params.newCarrierName,
      remark: params.remark,
    }),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return {
    data: await response.json(),
    requestId: response.headers.get('x-request-id') || 'local',
  };
}

export async function getAuditEvents(
  params?: AuditEventListParams
): Promise<ApiResult<AuditEventListResponse>> {
  const searchParams = new URLSearchParams();
  if (params?.entityType) searchParams.append('entityType', params.entityType);
  if (params?.entityId) searchParams.append('entityId', params.entityId);
  if (params?.action) searchParams.append('action', params.action);
  if (params?.startDate) searchParams.append('startDate', params.startDate);
  if (params?.endDate) searchParams.append('endDate', params.endDate);
  if (params?.page) searchParams.append('page', params.page.toString());
  if (params?.pageSize) searchParams.append('pageSize', params.pageSize.toString());

  const queryString = searchParams.toString();
  const path = queryString ? `/api/audit-events?${queryString}` : '/api/audit-events';

  return requestJson<AuditEventListResponse>(path);
}

export const mockWarehouses: Warehouse[] = [
  { id: 'wh-001', name: '华东仓库', code: 'WH-HD', location: '上海市浦东新区' },
  { id: 'wh-002', name: '华南仓库', code: 'WH-HN', location: '广州市天河区' },
  { id: 'wh-003', name: '华北仓库', code: 'WH-HB', location: '北京市朝阳区' },
];

export const mockCarriers: Carrier[] = [
  { id: 'car-001', name: '顺丰速运', code: 'SF', type: 'express' },
  { id: 'car-002', name: '京东物流', code: 'JD', type: 'express' },
  { id: 'car-003', name: '中通快递', code: 'ZT', type: 'express' },
  { id: 'car-004', name: '德邦物流', code: 'DB', type: 'logistics' },
  { id: 'car-005', name: '自营配送', code: 'ZY', type: 'self' },
];

export const generateMockDispatchOrders = (): DispatchOrder[] => {
  const now = new Date();
  const orders: DispatchOrder[] = [];

  const statuses: DispatchOrder['status'][] = ['pending', 'assigned', 'in_transit', 'delivered', 'exception'];
  const priorities: DispatchOrder['priority'][] = ['low', 'medium', 'high', 'urgent'];
  const warehouses = mockWarehouses;
  const carriers = mockCarriers;

  for (let i = 1; i <= 25; i++) {
    const warehouse = warehouses[Math.floor(Math.random() * warehouses.length)];
    const carrier = carriers[Math.floor(Math.random() * carriers.length)];
    const status = statuses[Math.floor(Math.random() * statuses.length)];
    const priority = priorities[Math.floor(Math.random() * priorities.length)];
    
    const estimatedDeparture = new Date(now.getTime() + Math.random() * 7 * 24 * 60 * 60 * 1000 - 3 * 24 * 60 * 60 * 1000);
    const estimatedArrival = new Date(estimatedDeparture.getTime() + Math.random() * 5 * 24 * 60 * 60 * 1000 + 24 * 60 * 60 * 1000);
    
    const isOverdue = estimatedArrival < now && status !== 'delivered' && status !== 'cancelled';
    const overdueDays = isOverdue ? Math.floor((now.getTime() - estimatedArrival.getTime()) / (24 * 60 * 60 * 1000)) : 0;
    
    orders.push({
      id: `order-${String(i).padStart(4, '0')}`,
      orderNo: `DO${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(i).padStart(6, '0')}`,
      status,
      priority,
      warehouseId: warehouse.id,
      warehouseName: warehouse.name,
      carrierId: carrier.id,
      carrierName: carrier.name,
      origin: warehouse.location,
      destination: ['深圳市南山区', '杭州市西湖区', '南京市鼓楼区', '成都市武侯区', '武汉市洪山区'][Math.floor(Math.random() * 5)],
      estimatedDepartureTime: estimatedDeparture.toISOString(),
      estimatedArrivalTime: estimatedArrival.toISOString(),
      actualDepartureTime: status !== 'pending' ? new Date(estimatedDeparture.getTime() + Math.random() * 24 * 60 * 60 * 1000).toISOString() : null,
      actualArrivalTime: status === 'delivered' ? new Date(estimatedArrival.getTime() + Math.random() * 24 * 60 * 60 * 1000).toISOString() : null,
      items: [
        {
          sku: `SKU${String(Math.floor(Math.random() * 1000)).padStart(5, '0')}`,
          name: ['电子产品', '服装鞋帽', '食品饮料', '家居用品', '办公用品'][Math.floor(Math.random() * 5)],
          quantity: Math.floor(Math.random() * 100) + 1,
          unit: ['件', '箱', '个', '套'][Math.floor(Math.random() * 4)],
        },
      ],
      totalWeight: Math.floor(Math.random() * 1000) + 10,
      totalVolume: Math.floor(Math.random() * 100) + 1,
      createdAt: new Date(now.getTime() - Math.random() * 30 * 24 * 60 * 60 * 1000).toISOString(),
      updatedAt: new Date(now.getTime() - Math.random() * 7 * 24 * 60 * 60 * 1000).toISOString(),
      createdBy: '系统管理员',
      assignedBy: status !== 'pending' ? '调度员张三' : null,
      remark: overdueDays > 0 ? `已超时 ${overdueDays} 天` : null,
    });
  }

  return orders;
};

export const mockDispatchOrders = generateMockDispatchOrders();

export const mockAuditEvents: AuditEvent[] = [
  {
    id: 'audit-001',
    entityType: 'dispatch_order',
    entityId: 'order-0001',
    action: 'create',
    description: '创建调度单',
    operator: '系统管理员',
    operatorId: 'user-001',
    timestamp: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    details: { orderNo: 'DO20260505000001', status: 'pending' },
    ipAddress: '192.168.1.100',
  },
  {
    id: 'audit-002',
    entityType: 'dispatch_order',
    entityId: 'order-0001',
    action: 'assign',
    description: '分配承运商',
    operator: '调度员张三',
    operatorId: 'user-002',
    timestamp: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(),
    details: { from: null, to: 'car-001', carrierName: '顺丰速运' },
    ipAddress: '192.168.1.101',
  },
];
