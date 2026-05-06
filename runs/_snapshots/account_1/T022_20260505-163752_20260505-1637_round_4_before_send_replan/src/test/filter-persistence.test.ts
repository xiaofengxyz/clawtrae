import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useOpsStore } from '../state/useOpsStore';

const STORAGE_KEY = 'ops-storage';

describe('筛选条件持久化测试', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  const getStoredState = (): Record<string, unknown> | null => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      return JSON.parse(stored).state;
    }
    return null;
  };

  describe('基本筛选条件管理', () => {
    it('应该能够设置和获取筛选条件', () => {
      useOpsStore.setState(useOpsStore.getInitialState());
      const store = useOpsStore.getState();

      expect(store.filters).toEqual({});

      store.setFilter('status', 'pending');
      const updatedStore = useOpsStore.getState();
      
      expect(updatedStore.filters).toEqual({ status: 'pending' });
    });

    it('应该能够设置多个筛选条件', () => {
      useOpsStore.setState(useOpsStore.getInitialState());
      const store = useOpsStore.getState();

      store.setFilter('status', 'pending');
      store.setFilter('priority', 'high');
      store.setFilter('warehouseId', 'wh-001');

      const updatedStore = useOpsStore.getState();
      expect(updatedStore.filters).toEqual({
        status: 'pending',
        priority: 'high',
        warehouseId: 'wh-001',
      });
    });

    it('应该能够清除单个筛选条件', () => {
      useOpsStore.setState(useOpsStore.getInitialState());
      const store = useOpsStore.getState();

      store.setFilter('status', 'pending');
      store.setFilter('priority', 'high');
      expect(useOpsStore.getState().filters).toEqual({ status: 'pending', priority: 'high' });

      store.clearFilter('status');
      const updatedStore = useOpsStore.getState();
      expect(updatedStore.filters).toEqual({ priority: 'high' });
    });

    it('应该能够清除所有筛选条件', () => {
      useOpsStore.setState(useOpsStore.getInitialState());
      const store = useOpsStore.getState();

      store.setFilter('status', 'pending');
      store.setFilter('priority', 'high');
      store.setFilter('warehouseId', 'wh-001');
      expect(Object.keys(useOpsStore.getState().filters).length).toBe(3);

      store.clearAllFilters();
      const updatedStore = useOpsStore.getState();
      expect(updatedStore.filters).toEqual({});
    });

    it('更新已存在的筛选条件应该覆盖旧值', () => {
      useOpsStore.setState(useOpsStore.getInitialState());
      const store = useOpsStore.getState();

      store.setFilter('status', 'pending');
      expect(useOpsStore.getState().filters.status).toBe('pending');

      store.setFilter('status', 'in_transit');
      const updatedStore = useOpsStore.getState();
      expect(updatedStore.filters.status).toBe('in_transit');
    });

    it('清除不存在的筛选条件应该不报错', () => {
      useOpsStore.setState(useOpsStore.getInitialState());
      const store = useOpsStore.getState();

      expect(() => {
        store.clearFilter('non-existent-key');
      }).not.toThrow();

      expect(useOpsStore.getState().filters).toEqual({});
    });
  });

  describe('分组方式和搜索条件', () => {
    it('应该能够设置和获取分组方式', () => {
      useOpsStore.setState(useOpsStore.getInitialState());
      const store = useOpsStore.getState();

      expect(store.groupBy).toBe('carrier');

      store.setGroupBy('warehouse');
      const updatedStore = useOpsStore.getState();
      expect(updatedStore.groupBy).toBe('warehouse');
    });

    it('应该能够设置和获取搜索查询', () => {
      useOpsStore.setState(useOpsStore.getInitialState());
      const store = useOpsStore.getState();

      expect(store.searchQuery).toBe('');

      store.setSearchQuery('顺丰速运');
      const updatedStore = useOpsStore.getState();
      expect(updatedStore.searchQuery).toBe('顺丰速运');
    });

    it('搜索查询应该可以为空字符串', () => {
      useOpsStore.setState(useOpsStore.getInitialState());
      const store = useOpsStore.getState();

      store.setSearchQuery('some query');
      expect(useOpsStore.getState().searchQuery).toBe('some query');

      store.setSearchQuery('');
      const updatedStore = useOpsStore.getState();
      expect(updatedStore.searchQuery).toBe('');
    });
  });

  describe('持久化到 localStorage', () => {
    it('筛选条件应该被持久化到 localStorage', () => {
      useOpsStore.setState(useOpsStore.getInitialState());
      const store = useOpsStore.getState();

      store.setFilter('status', 'pending');
      store.setFilter('priority', 'high');
      store.setGroupBy('warehouse');
      store.setSearchQuery('测试搜索');

      const storedState = getStoredState();
      
      expect(storedState?.filters).toEqual({ status: 'pending', priority: 'high' });
      expect(storedState?.groupBy).toBe('warehouse');
      expect(storedState?.searchQuery).toBe('测试搜索');
    });

    it('不应该持久化不需要持久化的状态', () => {
      useOpsStore.setState(useOpsStore.getInitialState());
      const store = useOpsStore.getState();

      store.setSelectedTask('task-001');
      store.setLoading(true);
      store.setError('some error');
      store.addNotification({ type: 'info', title: 'Test', message: 'Test message' });

      const storedState = getStoredState();
      
      expect(storedState?.selectedTask).toBeUndefined();
      expect(storedState?.loading).toBeUndefined();
      expect(storedState?.error).toBeUndefined();
      expect(storedState?.notifications).toBeUndefined();
    });

    it('清除筛选条件后 localStorage 应该更新', () => {
      useOpsStore.setState(useOpsStore.getInitialState());
      const store = useOpsStore.getState();

      store.setFilter('status', 'pending');
      store.setFilter('priority', 'high');
      expect(getStoredState()?.filters).toEqual({ status: 'pending', priority: 'high' });

      store.clearFilter('status');
      expect(getStoredState()?.filters).toEqual({ priority: 'high' });

      store.clearAllFilters();
      expect(getStoredState()?.filters).toEqual({});
    });

    it('从 localStorage 恢复时应该正确恢复状态', () => {
      const testState = {
        state: {
          filters: { status: 'in_transit', priority: 'urgent' },
          groupBy: 'warehouse',
          searchQuery: '华东仓库',
        },
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(testState));

      useOpsStore.setState(useOpsStore.getInitialState());
      useOpsStore.persist.rehydrate();

      const store = useOpsStore.getState();
      expect(store.filters).toEqual({ status: 'in_transit', priority: 'urgent' });
      expect(store.groupBy).toBe('warehouse');
      expect(store.searchQuery).toBe('华东仓库');
    });
  });

  describe('边界条件测试', () => {
    it('空字符串作为筛选值应该被允许', () => {
      useOpsStore.setState(useOpsStore.getInitialState());
      const store = useOpsStore.getState();

      store.setFilter('customFilter', '');
      const updatedStore = useOpsStore.getState();
      expect(updatedStore.filters).toEqual({ customFilter: '' });
    });

    it('特殊字符作为筛选值应该正确存储', () => {
      useOpsStore.setState(useOpsStore.getInitialState());
      const store = useOpsStore.getState();

      const specialValue = '!@#$%^&*()_+{}|:"<>?[]\\;,./';
      store.setFilter('special', specialValue);

      const updatedStore = useOpsStore.getState();
      expect(updatedStore.filters.special).toBe(specialValue);
    });

    it('长字符串作为筛选值应该正确存储', () => {
      useOpsStore.setState(useOpsStore.getInitialState());
      const store = useOpsStore.getState();

      const longValue = 'a'.repeat(1000);
      store.setFilter('longValue', longValue);

      const updatedStore = useOpsStore.getState();
      expect(updatedStore.filters.longValue).toBe(longValue);
      expect(updatedStore.filters.longValue.length).toBe(1000);
    });

    it('筛选条件键名应该支持各种字符', () => {
      useOpsStore.setState(useOpsStore.getInitialState());
      const store = useOpsStore.getState();

      store.setFilter('camelCaseKey', 'value1');
      store.setFilter('kebab-case-key', 'value2');
      store.setFilter('snake_case_key', 'value3');
      store.setFilter('key.with.dots', 'value4');

      const updatedStore = useOpsStore.getState();
      expect(updatedStore.filters['camelCaseKey']).toBe('value1');
      expect(updatedStore.filters['kebab-case-key']).toBe('value2');
      expect(updatedStore.filters['snake_case_key']).toBe('value3');
      expect(updatedStore.filters['key.with.dots']).toBe('value4');
    });

    it('localStorage 不可用时应该不报错', () => {
      const originalGetItem = Storage.prototype.getItem;
      const originalSetItem = Storage.prototype.setItem;
      
      Storage.prototype.getItem = vi.fn().mockImplementation(() => {
        throw new Error('Quota exceeded');
      });
      Storage.prototype.setItem = vi.fn().mockImplementation(() => {
        throw new Error('Quota exceeded');
      });

      useOpsStore.setState(useOpsStore.getInitialState());
      const store = useOpsStore.getState();

      expect(() => {
        store.setFilter('status', 'pending');
      }).not.toThrow();

      Storage.prototype.getItem = originalGetItem;
      Storage.prototype.setItem = originalSetItem;
    });

    it('损坏的 localStorage 数据应该被忽略', () => {
      localStorage.setItem(STORAGE_KEY, '{invalid json}');

      expect(() => {
        useOpsStore.persist.rehydrate();
      }).not.toThrow();

      const store = useOpsStore.getState();
      expect(store.filters).toEqual({});
    });
  });

  describe('场景测试', () => {
    it('用户关闭页面后重新打开应该恢复筛选条件', () => {
      useOpsStore.setState(useOpsStore.getInitialState());
      const store = useOpsStore.getState();

      store.setFilter('status', 'in_transit');
      store.setFilter('carrierId', 'car-001');
      store.setGroupBy('warehouse');
      store.setSearchQuery('华东');

      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          state: {
            filters: { status: 'in_transit', carrierId: 'car-001' },
            groupBy: 'warehouse',
            searchQuery: '华东',
          },
          version: 0,
        })
      );

      useOpsStore.setState(useOpsStore.getInitialState());
      useOpsStore.persist.rehydrate();

      const rehydratedStore = useOpsStore.getState();
      expect(rehydratedStore.filters).toEqual({ status: 'in_transit', carrierId: 'car-001' });
      expect(rehydratedStore.groupBy).toBe('warehouse');
      expect(rehydratedStore.searchQuery).toBe('华东');
    });

    it('多次修改筛选条件后应该保持最新状态', () => {
      useOpsStore.setState(useOpsStore.getInitialState());
      const store = useOpsStore.getState();

      store.setFilter('status', 'pending');
      store.setFilter('priority', 'high');
      store.setGroupBy('carrier');
      store.setSearchQuery('query1');

      store.setFilter('status', 'in_transit');
      store.clearFilter('priority');
      store.setGroupBy('warehouse');
      store.setSearchQuery('query2');

      const updatedStore = useOpsStore.getState();
      expect(updatedStore.filters).toEqual({ status: 'in_transit' });
      expect(updatedStore.groupBy).toBe('warehouse');
      expect(updatedStore.searchQuery).toBe('query2');

      const storedState = getStoredState();
      expect(storedState?.filters).toEqual({ status: 'in_transit' });
      expect(storedState?.groupBy).toBe('warehouse');
      expect(storedState?.searchQuery).toBe('query2');
    });
  });
});
