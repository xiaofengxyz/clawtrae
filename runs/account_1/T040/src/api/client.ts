import { Warehouse, Carrier, Route } from '../state/useOpsStore';

export type ApiResult<T> = { data: T; requestId: string };

async function requestJson<T>(path: string, options?: RequestInit): Promise<ApiResult<T>> {
  const res = await fetch(path, options);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return { data: await res.json(), requestId: res.headers.get("x-request-id") || "local" };
}

export const api = {
  getWarehouses: async (): Promise<ApiResult<Warehouse[]>> => {
    return requestJson<Warehouse[]>('/api/warehouses');
  },

  getCarriers: async (): Promise<ApiResult<Carrier[]>> => {
    return requestJson<Carrier[]>('/api/carriers');
  },

  getRoutes: async (): Promise<ApiResult<Route[]>> => {
    return requestJson<Route[]>('/api/routes');
  },

  updateRouteEta: async (routeId: string, eta: string): Promise<ApiResult<Route>> => {
    return requestJson<Route>(`/api/routes/${routeId}/eta`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eta }),
    });
  },

  lockRoute: async (routeId: string): Promise<ApiResult<Route>> => {
    return requestJson<Route>(`/api/routes/${routeId}/lock`, {
      method: 'POST',
    });
  },

  unlockRoute: async (routeId: string): Promise<ApiResult<Route>> => {
    return requestJson<Route>(`/api/routes/${routeId}/unlock`, {
      method: 'POST',
    });
  },

  filterRoutes: async (filters: Record<string, string>): Promise<ApiResult<Route[]>> => {
    const params = new URLSearchParams(filters);
    return requestJson<Route[]>(`/api/routes?${params.toString()}`);
  },
};

export const mockData = {
  warehouses: [
    { id: 'w1', name: '华东仓', address: '上海市浦东新区临港大道100号', lat: 31.1, lng: 121.8 },
    { id: 'w2', name: '华北仓', address: '北京市通州区张家湾镇', lat: 39.9, lng: 116.7 },
    { id: 'w3', name: '华南仓', address: '广州市番禺区化龙镇', lat: 23.0, lng: 113.4 },
  ],
  carriers: [
    { id: 'c1', name: '顺丰速运', vehicleType: '厢式货车', capacity: 5000 },
    { id: 'c2', name: '京东物流', vehicleType: '冷藏车', capacity: 3000 },
    { id: 'c3', name: '德邦物流', vehicleType: '平板车', capacity: 8000 },
  ],
  routes: [
    {
      id: 'r1',
      warehouseId: 'w1',
      carrierId: 'c1',
      status: 'in_transit' as const,
      eta: '2026-05-06T16:30:00Z',
      originalEta: '2026-05-06T15:00:00Z',
      riskLevel: 'medium' as const,
      riskDescription: '高速公路拥堵，预计延误1.5小时',
      distance: 285,
      locked: false,
      createdAt: '2026-05-06T08:00:00Z',
      updatedAt: '2026-05-06T12:00:00Z',
    },
    {
      id: 'r2',
      warehouseId: 'w2',
      carrierId: 'c2',
      status: 'pending' as const,
      eta: '2026-05-07T10:00:00Z',
      originalEta: '2026-05-07T10:00:00Z',
      riskLevel: 'low' as const,
      riskDescription: '路线正常，无异常',
      distance: 420,
      locked: false,
      createdAt: '2026-05-06T09:00:00Z',
      updatedAt: '2026-05-06T09:00:00Z',
    },
    {
      id: 'r3',
      warehouseId: 'w3',
      carrierId: 'c3',
      status: 'delayed' as const,
      eta: '2026-05-08T08:00:00Z',
      originalEta: '2026-05-06T20:00:00Z',
      riskLevel: 'high' as const,
      riskDescription: '台风天气影响，道路封闭',
      distance: 650,
      locked: false,
      createdAt: '2026-05-05T14:00:00Z',
      updatedAt: '2026-05-06T10:00:00Z',
    },
    {
      id: 'r4',
      warehouseId: 'w1',
      carrierId: 'c2',
      status: 'locked' as const,
      eta: '2026-05-07T14:00:00Z',
      originalEta: '2026-05-07T14:00:00Z',
      riskLevel: 'low' as const,
      riskDescription: '已手动锁定路线',
      distance: 180,
      locked: true,
      createdAt: '2026-05-06T07:00:00Z',
      updatedAt: '2026-05-06T11:00:00Z',
    },
  ],
};
