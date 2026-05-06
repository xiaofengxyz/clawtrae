import { create } from "zustand";
import { api, mockData } from "../api/client";

export type RouteStatus = 'pending' | 'in_transit' | 'delayed' | 'completed' | 'locked';
export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export interface Warehouse {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
}

export interface Carrier {
  id: string;
  name: string;
  vehicleType: string;
  capacity: number;
}

export interface Route {
  id: string;
  warehouseId: string;
  carrierId: string;
  status: RouteStatus;
  eta: string;
  originalEta: string;
  riskLevel: RiskLevel;
  riskDescription: string;
  distance: number;
  locked: boolean;
  createdAt: string;
  updatedAt: string;
}

type State = {
  selectedTask: string | null;
  selectedRoute: string | null;
  selectedWarehouse: string | null;
  filters: Record<string, string>;
  warehouses: Warehouse[];
  carriers: Carrier[];
  routes: Route[];
  isLoading: boolean;
  pendingOperations: Set<string>;
  notification: { message: string; type: 'success' | 'error' | 'info' } | null;
  setSelectedTask: (id: string | null) => void;
  setSelectedRoute: (id: string | null) => void;
  setSelectedWarehouse: (id: string | null) => void;
  setFilter: (key: string, value: string) => void;
  setWarehouses: (warehouses: Warehouse[]) => void;
  setCarriers: (carriers: Carrier[]) => void;
  setRoutes: (routes: Route[]) => void;
  setIsLoading: (loading: boolean) => void;
  setNotification: (notification: { message: string; type: 'success' | 'error' | 'info' } | null) => void;
  updateRouteEta: (routeId: string, newEta: string) => Promise<void>;
  lockRoute: (routeId: string) => Promise<void>;
  unlockRoute: (routeId: string) => Promise<void>;
  resetRouteEta: (routeId: string) => void;
  resetAllEta: () => void;
};

export const useOpsStore = create<State>((set, get) => ({
  selectedTask: null,
  selectedRoute: null,
  selectedWarehouse: null,
  filters: {},
  warehouses: [],
  carriers: [],
  routes: [],
  isLoading: false,
  pendingOperations: new Set(),
  notification: null,
  setSelectedTask: (id) => set({ selectedTask: id }),
  setSelectedRoute: (id) => set({ selectedRoute: id }),
  setSelectedWarehouse: (id) => set((state) => {
    // 切换仓库时重置所有路线状态（包括 ETA 和锁定状态）
    const resetRoutes = state.routes.map(route => {
      const originalRoute = mockData.routes.find(r => r.id === route.id);
      if (originalRoute) {
        return { ...originalRoute };
      }
      return {
        ...route,
        eta: route.originalEta,
        locked: false,
        status: route.status === 'locked' ? 'pending' : route.status
      };
    });
    return { selectedWarehouse: id, routes: resetRoutes };
  }),
  setFilter: (key, value) =>
    set((state) => ({ filters: { ...state.filters, [key]: value } })),
  setWarehouses: (warehouses) => set({ warehouses }),
  setCarriers: (carriers) => set({ carriers }),
  setRoutes: (routes) => set({ routes }),
  setIsLoading: (isLoading) => set({ isLoading }),
  setNotification: (notification) => set({ notification }),
  resetRouteEta: (routeId) =>
    set((state) => ({
      routes: state.routes.map((route) =>
        route.id === routeId
          ? { ...route, eta: route.originalEta, updatedAt: new Date().toISOString() }
          : route
      ),
    })),
  resetAllEta: () =>
    set((state) => ({
      routes: state.routes.map((route) => ({
        ...route,
        eta: route.originalEta,
        updatedAt: new Date().toISOString()
      })),
    })),
  updateRouteEta: async (routeId, newEta) => {
    const state = get();
    const route = state.routes.find(r => r.id === routeId);
    if (!route) return;

    // 保存完整的原始状态快照
    const originalState = { ...route };
    const operationId = `eta-${routeId}`;

    // 乐观更新
    set((state) => ({
      pendingOperations: new Set(state.pendingOperations).add(operationId),
      routes: state.routes.map((r) =>
        r.id === routeId
          ? { ...r, eta: newEta, updatedAt: new Date().toISOString() }
          : r
      ),
    }));

    try {
      // 模拟 API 调用（这里我们用 mock 数据模拟 50% 失败率来测试回滚）
      await new Promise((resolve, reject) => {
        setTimeout(() => {
          if (Math.random() > 0.5) {
            resolve(undefined);
          } else {
            reject(new Error('网络错误'));
          }
        }, 500);
      });

      set((state) => ({
        pendingOperations: new Set([...state.pendingOperations].filter(id => id !== operationId)),
        notification: { message: 'ETA 已更新', type: 'success' },
      }));
    } catch (error) {
      // 失败回滚 - 使用原始状态快照完整恢复
      set((state) => ({
        pendingOperations: new Set([...state.pendingOperations].filter(id => id !== operationId)),
        routes: state.routes.map((r) =>
          r.id === routeId
            ? { ...originalState, updatedAt: new Date().toISOString() }
            : r
        ),
        notification: { message: 'ETA 更新失败，已回滚', type: 'error' },
      }));
      throw error;
    }
  },
  lockRoute: async (routeId) => {
    const state = get();
    const route = state.routes.find(r => r.id === routeId);
    if (!route || route.locked) return;

    // 保存完整的原始状态快照
    const originalState = { ...route };
    const operationId = `lock-${routeId}`;

    // 乐观更新
    set((state) => ({
      pendingOperations: new Set(state.pendingOperations).add(operationId),
      routes: state.routes.map((r) =>
        r.id === routeId
          ? { ...r, locked: true, status: 'locked', updatedAt: new Date().toISOString() }
          : r
      ),
    }));

    try {
      // 模拟 API 调用（50% 失败率）
      await new Promise((resolve, reject) => {
        setTimeout(() => {
          if (Math.random() > 0.5) {
            resolve(undefined);
          } else {
            reject(new Error('锁定失败'));
          }
        }, 500);
      });

      set((state) => ({
        pendingOperations: new Set([...state.pendingOperations].filter(id => id !== operationId)),
        notification: { message: '路线已锁定', type: 'success' },
      }));
    } catch (error) {
      // 失败回滚 - 使用原始状态快照完整恢复
      set((state) => ({
        pendingOperations: new Set([...state.pendingOperations].filter(id => id !== operationId)),
        routes: state.routes.map((r) =>
          r.id === routeId
            ? { ...originalState, updatedAt: new Date().toISOString() }
            : r
        ),
        notification: { message: '路线锁定失败，已回滚', type: 'error' },
      }));
      throw error;
    }
  },
  unlockRoute: async (routeId) => {
    const state = get();
    const route = state.routes.find(r => r.id === routeId);
    if (!route || !route.locked) return;

    // 保存完整的原始状态快照
    const originalState = { ...route };
    const operationId = `unlock-${routeId}`;

    // 乐观更新
    set((state) => ({
      pendingOperations: new Set(state.pendingOperations).add(operationId),
      routes: state.routes.map((r) =>
        r.id === routeId
          ? { ...r, locked: false, status: 'pending', updatedAt: new Date().toISOString() }
          : r
      ),
    }));

    try {
      // 模拟 API 调用（50% 失败率）
      await new Promise((resolve, reject) => {
        setTimeout(() => {
          if (Math.random() > 0.5) {
            resolve(undefined);
          } else {
            reject(new Error('解锁失败'));
          }
        }, 500);
      });

      set((state) => ({
        pendingOperations: new Set([...state.pendingOperations].filter(id => id !== operationId)),
        notification: { message: '路线已解锁', type: 'success' },
      }));
    } catch (error) {
      // 失败回滚 - 使用原始状态快照完整恢复
      set((state) => ({
        pendingOperations: new Set([...state.pendingOperations].filter(id => id !== operationId)),
        routes: state.routes.map((r) =>
          r.id === routeId
            ? { ...originalState, updatedAt: new Date().toISOString() }
            : r
        ),
        notification: { message: '路线解锁失败，已回滚', type: 'error' },
      }));
      throw error;
    }
  },
}));
