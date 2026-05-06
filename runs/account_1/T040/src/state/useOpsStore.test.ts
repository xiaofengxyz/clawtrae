import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useOpsStore } from './useOpsStore';
import { mockData } from '../api/client';

describe('useOpsStore', () => {
  beforeEach(() => {
    // 重置 store 状态
    useOpsStore.setState({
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
    });
  });

  describe('基本状态管理', () => {
    it('应该正确设置选中的路线', () => {
      useOpsStore.getState().setSelectedRoute('r1');
      expect(useOpsStore.getState().selectedRoute).toBe('r1');
    });

    it('应该正确设置选中的仓库', () => {
      useOpsStore.getState().setSelectedWarehouse('w1');
      expect(useOpsStore.getState().selectedWarehouse).toBe('w1');
    });

    it('应该正确设置筛选条件', () => {
      useOpsStore.getState().setFilter('riskLevel', 'high');
      expect(useOpsStore.getState().filters.riskLevel).toBe('high');
    });

    it('应该正确设置仓库、承运商和路线数据', () => {
      useOpsStore.getState().setWarehouses(mockData.warehouses);
      useOpsStore.getState().setCarriers(mockData.carriers);
      useOpsStore.getState().setRoutes(mockData.routes);
      
      expect(useOpsStore.getState().warehouses.length).toBe(3);
      expect(useOpsStore.getState().carriers.length).toBe(3);
      expect(useOpsStore.getState().routes.length).toBe(4);
    });
  });

  describe('ETA 缓存失效', () => {
    it('应该在切换仓库时重置所有 ETA 和锁定状态', () => {
      useOpsStore.setState({
        routes: [
          {
            ...mockData.routes[0],
            eta: '2026-05-06T18:00:00Z',
            locked: true,
            status: 'locked',
          },
        ],
      });

      useOpsStore.getState().setSelectedWarehouse('w2');
      const resetRoute = useOpsStore.getState().routes[0];
      
      expect(resetRoute.eta).toEqual(resetRoute.originalEta);
      expect(resetRoute.locked).toBe(false);
      expect(resetRoute.status).not.toBe('locked');
    });

    it('应该能够重置单个路线的 ETA', () => {
      useOpsStore.setState({
        routes: [
          {
            ...mockData.routes[0],
            eta: '2026-05-06T18:00:00Z',
          },
        ],
      });

      useOpsStore.getState().resetRouteEta('r1');
      const resetRoute = useOpsStore.getState().routes[0];
      
      expect(resetRoute.eta).toEqual(resetRoute.originalEta);
    });

    it('应该能够重置所有路线的 ETA', () => {
      useOpsStore.setState({
        routes: mockData.routes.map(r => ({
          ...r,
          eta: '2026-05-06T20:00:00Z',
        })),
      });

      useOpsStore.getState().resetAllEta();
      
      useOpsStore.getState().routes.forEach(route => {
        expect(route.eta).toEqual(route.originalEta);
      });
    });
  });

  describe('锁定失败回滚', () => {
    it('应该在锁定失败时回滚状态', async () => {
      // Mock Math.random 总是返回 0 以触发失败
      vi.spyOn(Math, 'random').mockReturnValue(0);
      
      useOpsStore.setState({
        routes: [mockData.routes[0]],
      });

      const originalRoute = { ...useOpsStore.getState().routes[0] };
      
      await expect(useOpsStore.getState().lockRoute('r1')).rejects.toThrow();
      
      const routeAfterRollback = useOpsStore.getState().routes[0];
      expect(routeAfterRollback.locked).toEqual(originalRoute.locked);
      expect(routeAfterRollback.status).toEqual(originalRoute.status);
      expect(useOpsStore.getState().notification?.type).toBe('error');
      
      vi.restoreAllMocks();
    });

    it('应该在解锁失败时回滚状态', async () => {
      vi.spyOn(Math, 'random').mockReturnValue(0);
      
      useOpsStore.setState({
        routes: [
          {
            ...mockData.routes[0],
            locked: true,
            status: 'locked',
          },
        ],
      });

      const originalRoute = { ...useOpsStore.getState().routes[0] };
      
      await expect(useOpsStore.getState().unlockRoute('r1')).rejects.toThrow();
      
      const routeAfterRollback = useOpsStore.getState().routes[0];
      expect(routeAfterRollback.locked).toEqual(originalRoute.locked);
      expect(routeAfterRollback.status).toEqual(originalRoute.status);
      
      vi.restoreAllMocks();
    });

    it('应该在 ETA 更新失败时回滚状态', async () => {
      vi.spyOn(Math, 'random').mockReturnValue(0);
      
      useOpsStore.setState({
        routes: [mockData.routes[0]],
      });

      const originalRoute = { ...useOpsStore.getState().routes[0] };
      
      await expect(
        useOpsStore.getState().updateRouteEta('r1', '2026-05-06T20:00:00Z')
      ).rejects.toThrow();
      
      const routeAfterRollback = useOpsStore.getState().routes[0];
      expect(routeAfterRollback.eta).toEqual(originalRoute.eta);
      
      vi.restoreAllMocks();
    });
  });
});
