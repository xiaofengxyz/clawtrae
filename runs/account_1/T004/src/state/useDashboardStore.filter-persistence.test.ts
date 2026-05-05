import { describe, it, expect, beforeEach } from 'vitest';
import { useDashboardStore, STORAGE_KEYS } from '../state/useDashboardStore';
import { createFullMockState, createMockFilterCriteria } from './mocks';
import { defaultFilterCriteria } from '../types';

describe('筛选持久化测试', () => {
  beforeEach(() => {
    useDashboardStore.setState({
      swimlanes: {},
      tasks: {},
      filters: { ...defaultFilterCriteria },
      selectedTaskId: null,
      loading: false,
      error: null,
    });
    localStorage.clear();
  });

  describe('setFilters 持久化', () => {
    it('设置筛选条件后应该保存到 localStorage', () => {
      const { swimlanes, tasks } = createFullMockState();
      useDashboardStore.setState({ swimlanes, tasks });

      const newFilters = createMockFilterCriteria({
        searchText: '测试',
        priorities: ['high', 'urgent'],
        tags: ['安全', '核心'],
        assignees: ['张三', '李四'],
      });

      useDashboardStore.getState().setFilters(newFilters);

      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.filters.searchText).toBe('测试');
      expect(stateAfter.filters.priorities).toEqual(['high', 'urgent']);
      expect(stateAfter.filters.tags).toEqual(['安全', '核心']);
      expect(stateAfter.filters.assignees).toEqual(['张三', '李四']);

      const stored = localStorage.getItem(STORAGE_KEYS.FILTERS);
      expect(stored).not.toBeNull();
      const parsed = JSON.parse(stored!);
      expect(parsed.searchText).toBe('测试');
      expect(parsed.priorities).toEqual(['high', 'urgent']);
      expect(parsed.tags).toEqual(['安全', '核心']);
      expect(parsed.assignees).toEqual(['张三', '李四']);
    });

    it('部分更新筛选条件应该合并现有值', () => {
      const { swimlanes, tasks } = createFullMockState();
      useDashboardStore.setState({ swimlanes, tasks });

      useDashboardStore.getState().setFilters({
        searchText: '初始搜索',
        priorities: ['high'],
      });

      useDashboardStore.getState().setFilters({
        tags: ['安全'],
      });

      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.filters.searchText).toBe('初始搜索');
      expect(stateAfter.filters.priorities).toEqual(['high']);
      expect(stateAfter.filters.tags).toEqual(['安全']);
      expect(stateAfter.filters.assignees).toEqual([]);
    });

    it('设置 dateRange 应该正确保存和读取', () => {
      const { swimlanes, tasks } = createFullMockState();
      useDashboardStore.setState({ swimlanes, tasks });

      const startDate = new Date('2024-01-01');
      const endDate = new Date('2024-12-31');

      useDashboardStore.getState().setFilters({
        dateRange: { start: startDate, end: endDate },
      });

      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.filters.dateRange).not.toBeUndefined();
      expect(stateAfter.filters.dateRange?.start).toBeInstanceOf(Date);
      expect(stateAfter.filters.dateRange?.end).toBeInstanceOf(Date);

      const stored = localStorage.getItem(STORAGE_KEYS.FILTERS);
      expect(stored).not.toBeNull();
    });
  });

  describe('resetFilters 持久化', () => {
    it('重置筛选条件后应该保存默认值到 localStorage', () => {
      const { swimlanes, tasks } = createFullMockState();
      useDashboardStore.setState({ swimlanes, tasks });

      useDashboardStore.getState().setFilters({
        searchText: '测试',
        priorities: ['high'],
        tags: ['安全'],
        assignees: ['张三'],
      });

      useDashboardStore.getState().resetFilters();

      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.filters.searchText).toBe(defaultFilterCriteria.searchText);
      expect(stateAfter.filters.priorities).toEqual(defaultFilterCriteria.priorities);
      expect(stateAfter.filters.tags).toEqual(defaultFilterCriteria.tags);
      expect(stateAfter.filters.assignees).toEqual(defaultFilterCriteria.assignees);

      const stored = localStorage.getItem(STORAGE_KEYS.FILTERS);
      expect(stored).not.toBeNull();
      const parsed = JSON.parse(stored!);
      expect(parsed.searchText).toBe('');
      expect(parsed.priorities).toEqual([]);
      expect(parsed.tags).toEqual([]);
      expect(parsed.assignees).toEqual([]);
    });
  });

  describe('筛选条件加载', () => {
    it('初始化时应该从 localStorage 加载筛选条件', () => {
      const savedFilters = {
        searchText: '已保存的搜索',
        priorities: ['medium', 'high'],
        tags: ['性能', '文档'],
        assignees: ['李四', '王五'],
      };

      localStorage.setItem(STORAGE_KEYS.FILTERS, JSON.stringify(savedFilters));

      useDashboardStore.setState({
        swimlanes: {},
        tasks: {},
        filters: { ...defaultFilterCriteria },
        selectedTaskId: null,
        loading: false,
        error: null,
      });

      useDashboardStore.getState().loadData();

      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.filters.searchText).toBe('已保存的搜索');
      expect(stateAfter.filters.priorities).toEqual(['medium', 'high']);
      expect(stateAfter.filters.tags).toEqual(['性能', '文档']);
      expect(stateAfter.filters.assignees).toEqual(['李四', '王五']);
    });

    it('无效的存储数据应该使用默认值', () => {
      localStorage.setItem(STORAGE_KEYS.FILTERS, 'invalid json');

      const { swimlanes, tasks } = createFullMockState();
      useDashboardStore.setState({ swimlanes, tasks });

      useDashboardStore.getState().loadData();

      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.filters.searchText).toBe(defaultFilterCriteria.searchText);
      expect(stateAfter.filters.priorities).toEqual(defaultFilterCriteria.priorities);
    });

    it('空的存储数据应该使用默认值', () => {
      const { swimlanes, tasks } = createFullMockState();
      useDashboardStore.setState({ swimlanes, tasks });

      useDashboardStore.getState().loadData();

      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.filters.searchText).toBe(defaultFilterCriteria.searchText);
      expect(stateAfter.filters.priorities).toEqual(defaultFilterCriteria.priorities);
    });
  });

  describe('筛选条件类型验证', () => {
    it('无效的优先级类型应该被过滤', () => {
      const invalidFilters = {
        searchText: 123,
        priorities: ['invalid', 'high', null],
        tags: 'not an array',
        assignees: { name: '张三' },
      };

      localStorage.setItem(STORAGE_KEYS.FILTERS, JSON.stringify(invalidFilters));

      useDashboardStore.setState({
        swimlanes: {},
        tasks: {},
        filters: { ...defaultFilterCriteria },
        selectedTaskId: null,
        loading: false,
        error: null,
      });

      useDashboardStore.getState().loadData();

      const stateAfter = useDashboardStore.getState();
      expect(typeof stateAfter.filters.searchText).toBe('string');
      expect(Array.isArray(stateAfter.filters.priorities)).toBe(true);
      expect(Array.isArray(stateAfter.filters.tags)).toBe(true);
      expect(Array.isArray(stateAfter.filters.assignees)).toBe(true);
    });

    it('无效的日期范围应该被忽略', () => {
      const invalidDateFilters = {
        searchText: '',
        priorities: [],
        tags: [],
        assignees: [],
        dateRange: {
          start: 'not a date',
          end: null,
        },
      };

      localStorage.setItem(STORAGE_KEYS.FILTERS, JSON.stringify(invalidDateFilters));

      useDashboardStore.setState({
        swimlanes: {},
        tasks: {},
        filters: { ...defaultFilterCriteria },
        selectedTaskId: null,
        loading: false,
        error: null,
      });

      useDashboardStore.getState().loadData();

      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.filters.dateRange).toBeUndefined();
    });
  });

  describe('saveData 持久化', () => {
    it('saveData 应该保存当前筛选条件', () => {
      const { swimlanes, tasks } = createFullMockState();
      useDashboardStore.setState({ swimlanes, tasks });

      useDashboardStore.getState().setFilters({
        searchText: '保存测试',
        priorities: ['urgent'],
      });

      useDashboardStore.getState().saveData();

      const stored = localStorage.getItem(STORAGE_KEYS.FILTERS);
      expect(stored).not.toBeNull();
      const parsed = JSON.parse(stored!);
      expect(parsed.searchText).toBe('保存测试');
      expect(parsed.priorities).toEqual(['urgent']);
    });
  });
});
