import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useDashboardStore } from './useDashboardStore';
import { Task, Lane } from '../types';

describe('useDashboardStore - Drag Rollback', () => {
  beforeEach(() => {
    useDashboardStore.setState({
      lanes: [
        { id: 'todo', title: '待办', taskIds: ['task-1', 'task-2'], wipLimit: 5, color: '#3b82f6' },
        { id: 'in-progress', title: '进行中', taskIds: ['task-3'], wipLimit: 3, color: '#f59e0b' },
        { id: 'done', title: '已完成', taskIds: [], color: '#10b981' },
      ],
      tasks: [
        { id: 'task-1', title: 'Task 1', priority: 'high', tags: [], createdAt: '', updatedAt: '' },
        { id: 'task-2', title: 'Task 2', priority: 'medium', tags: [], createdAt: '', updatedAt: '' },
        { id: 'task-3', title: 'Task 3', priority: 'low', tags: [], createdAt: '', updatedAt: '' },
      ],
      dragSnapshot: null,
    });
  });

  afterEach(() => {
    useDashboardStore.setState({
      lanes: [
        { id: 'todo', title: '待办', taskIds: [], wipLimit: 5, color: '#3b82f6' },
        { id: 'in-progress', title: '进行中', taskIds: [], wipLimit: 3, color: '#f59e0b' },
        { id: 'review', title: '待评审', taskIds: [], wipLimit: 4, color: '#8b5cf6' },
        { id: 'done', title: '已完成', taskIds: [], color: '#10b981' },
      ],
      tasks: [
        {
          id: 'task-1',
          title: '设计用户认证模块开发',
          description: '实现用户登录、注册和权限管理功能',
          assignee: '张三',
          priority: 'high',
          tags: ['前端', '核心功能'],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: 'task-2',
          title: 'API接口文档',
          description: '编写RESTful API接口文档',
          assignee: '李四',
          priority: 'medium',
          tags: ['文档'],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: 'task-3',
          title: '单元测试编写',
          description: '为核心业务逻辑编写单元测试',
          assignee: '王五',
          priority: 'high',
          tags: ['测试', '质量保证'],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: 'task-4',
          title: '性能优化',
          description: '优化页面加载速度和响应时间',
          assignee: '张三',
          priority: 'low',
          tags: ['性能'],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      filters: {
        searchText: '',
        priority: 'all',
        assignee: 'all',
        tags: [],
      },
      selectedTaskId: null,
      isLoading: false,
      error: null,
      dragSnapshot: null,
    });
  });

  describe('saveDragSnapshot', () => {
    it('should save drag snapshot for existing task', () => {
      const { saveDragSnapshot, dragSnapshot, lanes } = useDashboardStore.getState();
      
      expect(dragSnapshot).toBeNull();
      
      saveDragSnapshot('task-1');
      
      const updatedState = useDashboardStore.getState();
      expect(updatedState.dragSnapshot).not.toBeNull();
      expect(updatedState.dragSnapshot?.taskId).toBe('task-1');
      expect(updatedState.dragSnapshot?.fromLaneId).toBe('todo');
      expect(updatedState.dragSnapshot?.fromIndex).toBe(0);
      expect(updatedState.dragSnapshot?.lanes).toEqual(lanes);
    });

    it('should not save snapshot for non-existent task', () => {
      const { saveDragSnapshot, dragSnapshot } = useDashboardStore.getState();
      
      saveDragSnapshot('non-existent-task');
      
      const updatedState = useDashboardStore.getState();
      expect(updatedState.dragSnapshot).toBeNull();
    });

    it('should not save snapshot for empty taskId', () => {
      const { saveDragSnapshot, dragSnapshot } = useDashboardStore.getState();
      
      saveDragSnapshot('');
      
      const updatedState = useDashboardStore.getState();
      expect(updatedState.dragSnapshot).toBeNull();
    });
  });

  describe('restoreDragSnapshot', () => {
    it('should restore lanes to snapshot state', () => {
      const { saveDragSnapshot, moveTask, restoreDragSnapshot, lanes } = useDashboardStore.getState();
      
      saveDragSnapshot('task-1');
      
      const snapshotBeforeMove = useDashboardStore.getState().dragSnapshot;
      expect(snapshotBeforeMove).not.toBeNull();
      
      moveTask('task-1', 'todo', 'in-progress', 0);
      
      const stateAfterMove = useDashboardStore.getState();
      expect(stateAfterMove.lanes.find(l => l.id === 'todo')?.taskIds).not.toContain('task-1');
      expect(stateAfterMove.lanes.find(l => l.id === 'in-progress')?.taskIds).toContain('task-1');
      
      restoreDragSnapshot();
      
      const stateAfterRestore = useDashboardStore.getState();
      expect(stateAfterRestore.lanes.find(l => l.id === 'todo')?.taskIds).toContain('task-1');
      expect(stateAfterRestore.lanes.find(l => l.id === 'in-progress')?.taskIds).not.toContain('task-1');
      expect(stateAfterRestore.dragSnapshot).toBeNull();
    });

    it('should do nothing when no snapshot exists', () => {
      const { restoreDragSnapshot, lanes } = useDashboardStore.getState();
      
      const lanesBefore = JSON.parse(JSON.stringify(lanes));
      restoreDragSnapshot();
      
      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.lanes).toEqual(lanesBefore);
    });
  });

  describe('clearDragSnapshot', () => {
    it('should clear existing snapshot', () => {
      const { saveDragSnapshot, clearDragSnapshot } = useDashboardStore.getState();
      
      saveDragSnapshot('task-1');
      expect(useDashboardStore.getState().dragSnapshot).not.toBeNull();
      
      clearDragSnapshot();
      expect(useDashboardStore.getState().dragSnapshot).toBeNull();
    });
  });

  describe('moveTask - boundary conditions', () => {
    it('should return false for invalid parameters', () => {
      const { moveTask } = useDashboardStore.getState();
      
      expect(moveTask('', 'todo', 'in-progress', 0)).toBe(false);
      expect(moveTask('task-1', '', 'in-progress', 0)).toBe(false);
      expect(moveTask('task-1', 'todo', '', 0)).toBe(false);
    });

    it('should return true when moving within same lane', () => {
      const { moveTask } = useDashboardStore.getState();
      
      expect(moveTask('task-1', 'todo', 'todo', 1)).toBe(true);
    });

    it('should return false when moving from non-existent lane', () => {
      const { moveTask } = useDashboardStore.getState();
      
      expect(moveTask('task-1', 'non-existent', 'in-progress', 0)).toBe(false);
    });

    it('should return false when moving to non-existent lane', () => {
      const { moveTask } = useDashboardStore.getState();
      
      expect(moveTask('task-1', 'todo', 'non-existent', 0)).toBe(false);
    });

    it('should return false when task does not exist in from lane', () => {
      const { moveTask } = useDashboardStore.getState();
      
      expect(moveTask('task-3', 'todo', 'in-progress', 0)).toBe(false);
    });

    it('should handle negative index safely', () => {
      const { moveTask } = useDashboardStore.getState();
      
      const result = moveTask('task-1', 'todo', 'in-progress', -1);
      expect(result).toBe(true);
      
      const stateAfter = useDashboardStore.getState();
      const inProgressLane = stateAfter.lanes.find(l => l.id === 'in-progress');
      expect(inProgressLane?.taskIds[0]).toBe('task-1');
    });

    it('should handle index larger than array length safely', () => {
      const { moveTask } = useDashboardStore.getState();
      
      const result = moveTask('task-1', 'todo', 'in-progress', 100);
      expect(result).toBe(true);
      
      const stateAfter = useDashboardStore.getState();
      const inProgressLane = stateAfter.lanes.find(l => l.id === 'in-progress');
      expect(inProgressLane?.taskIds[inProgressLane.taskIds.length - 1]).toBe('task-1');
    });
  });

  describe('reorderTasks - boundary conditions', () => {
    it('should do nothing when laneId is empty', () => {
      const { reorderTasks, lanes } = useDashboardStore.getState();
      
      const lanesBefore = JSON.parse(JSON.stringify(lanes));
      reorderTasks('', 0, 1);
      
      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.lanes).toEqual(lanesBefore);
    });

    it('should do nothing when fromIndex equals toIndex', () => {
      const { reorderTasks, lanes } = useDashboardStore.getState();
      
      const lanesBefore = JSON.parse(JSON.stringify(lanes));
      reorderTasks('todo', 0, 0);
      
      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.lanes).toEqual(lanesBefore);
    });

    it('should do nothing when lane does not exist', () => {
      const { reorderTasks, lanes } = useDashboardStore.getState();
      
      const lanesBefore = JSON.parse(JSON.stringify(lanes));
      reorderTasks('non-existent', 0, 1);
      
      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.lanes).toEqual(lanesBefore);
    });

    it('should do nothing when lane has less than 2 tasks', () => {
      const { reorderTasks, lanes } = useDashboardStore.getState();
      
      const lanesBefore = JSON.parse(JSON.stringify(lanes));
      reorderTasks('in-progress', 0, 1);
      
      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.lanes).toEqual(lanesBefore);
    });

    it('should reorder tasks with out-of-bounds indices', () => {
      const { reorderTasks, lanes } = useDashboardStore.getState();
      
      const todoLaneBefore = lanes.find(l => l.id === 'todo');
      expect(todoLaneBefore?.taskIds).toEqual(['task-1', 'task-2']);
      
      reorderTasks('todo', -1, 100);
      
      const stateAfter = useDashboardStore.getState();
      const todoLaneAfter = stateAfter.lanes.find(l => l.id === 'todo');
      expect(todoLaneAfter?.taskIds).toEqual(['task-2', 'task-1']);
    });
  });
});

describe('useDashboardStore - WIP Limit', () => {
  beforeEach(() => {
    useDashboardStore.setState({
      lanes: [
        { id: 'todo', title: '待办', taskIds: ['task-1', 'task-2', 'task-3', 'task-4', 'task-5'], wipLimit: 5, color: '#3b82f6' },
        { id: 'in-progress', title: '进行中', taskIds: ['task-6', 'task-7', 'task-8'], wipLimit: 3, color: '#f59e0b' },
        { id: 'done', title: '已完成', taskIds: [], color: '#10b981' },
      ],
      tasks: [
        { id: 'task-1', title: 'Task 1', priority: 'high', tags: [], createdAt: '', updatedAt: '' },
        { id: 'task-2', title: 'Task 2', priority: 'medium', tags: [], createdAt: '', updatedAt: '' },
        { id: 'task-3', title: 'Task 3', priority: 'low', tags: [], createdAt: '', updatedAt: '' },
        { id: 'task-4', title: 'Task 4', priority: 'high', tags: [], createdAt: '', updatedAt: '' },
        { id: 'task-5', title: 'Task 5', priority: 'medium', tags: [], createdAt: '', updatedAt: '' },
        { id: 'task-6', title: 'Task 6', priority: 'low', tags: [], createdAt: '', updatedAt: '' },
        { id: 'task-7', title: 'Task 7', priority: 'high', tags: [], createdAt: '', updatedAt: '' },
        { id: 'task-8', title: 'Task 8', priority: 'medium', tags: [], createdAt: '', updatedAt: '' },
      ],
      dragSnapshot: null,
    });
  });

  afterEach(() => {
    useDashboardStore.setState({
      lanes: [
        { id: 'todo', title: '待办', taskIds: [], wipLimit: 5, color: '#3b82f6' },
        { id: 'in-progress', title: '进行中', taskIds: [], wipLimit: 3, color: '#f59e0b' },
        { id: 'review', title: '待评审', taskIds: [], wipLimit: 4, color: '#8b5cf6' },
        { id: 'done', title: '已完成', taskIds: [], color: '#10b981' },
      ],
      tasks: [
        {
          id: 'task-1',
          title: '设计用户认证模块开发',
          description: '实现用户登录、注册和权限管理功能',
          assignee: '张三',
          priority: 'high',
          tags: ['前端', '核心功能'],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: 'task-2',
          title: 'API接口文档',
          description: '编写RESTful API接口文档',
          assignee: '李四',
          priority: 'medium',
          tags: ['文档'],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: 'task-3',
          title: '单元测试编写',
          description: '为核心业务逻辑编写单元测试',
          assignee: '王五',
          priority: 'high',
          tags: ['测试', '质量保证'],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: 'task-4',
          title: '性能优化',
          description: '优化页面加载速度和响应时间',
          assignee: '张三',
          priority: 'low',
          tags: ['性能'],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      filters: {
        searchText: '',
        priority: 'all',
        assignee: 'all',
        tags: [],
      },
      selectedTaskId: null,
      isLoading: false,
      error: null,
      dragSnapshot: null,
    });
  });

  describe('checkWipLimit', () => {
    it('should return isOverLimit false when under limit', () => {
      const { checkWipLimit } = useDashboardStore.getState();
      
      const result = checkWipLimit('todo');
      expect(result.isOverLimit).toBe(false);
      expect(result.currentCount).toBe(5);
      expect(result.limit).toBe(5);
    });

    it('should return isOverLimit true when over limit', () => {
      const { setLanes, checkWipLimit } = useDashboardStore.getState();
      
      setLanes([
        { id: 'todo', title: '待办', taskIds: ['task-1', 'task-2', 'task-3', 'task-4', 'task-5', 'task-6'], wipLimit: 5, color: '#3b82f6' },
      ]);
      
      const result = checkWipLimit('todo');
      expect(result.isOverLimit).toBe(true);
      expect(result.currentCount).toBe(6);
      expect(result.limit).toBe(5);
    });

    it('should return isOverLimit false when no wip limit defined', () => {
      const { checkWipLimit } = useDashboardStore.getState();
      
      const result = checkWipLimit('done');
      expect(result.isOverLimit).toBe(false);
      expect(result.limit).toBeUndefined();
    });

    it('should return default values for non-existent lane', () => {
      const { checkWipLimit } = useDashboardStore.getState();
      
      const result = checkWipLimit('non-existent');
      expect(result.isOverLimit).toBe(false);
      expect(result.currentCount).toBe(0);
      expect(result.limit).toBeUndefined();
    });
  });

  describe('moveTask with WIP limit', () => {
    it('should prevent moving to lane at WIP limit', () => {
      const { moveTask } = useDashboardStore.getState();
      
      const result = moveTask('task-1', 'todo', 'in-progress', 0);
      expect(result).toBe(false);
      
      const stateAfter = useDashboardStore.getState();
      const inProgressLane = stateAfter.lanes.find(l => l.id === 'in-progress');
      expect(inProgressLane?.taskIds).toHaveLength(3);
      expect(inProgressLane?.taskIds).not.toContain('task-1');
    });

    it('should allow moving within same lane even at WIP limit', () => {
      const { moveTask } = useDashboardStore.getState();
      
      const result = moveTask('task-6', 'in-progress', 'in-progress', 1);
      expect(result).toBe(true);
    });

    it('should allow moving task from lane at WIP limit to another lane', () => {
      const { moveTask } = useDashboardStore.getState();
      
      const result = moveTask('task-6', 'in-progress', 'done', 0);
      expect(result).toBe(true);
      
      const stateAfter = useDashboardStore.getState();
      const doneLane = stateAfter.lanes.find(l => l.id === 'done');
      expect(doneLane?.taskIds).toContain('task-6');
    });

    it('should allow moving when under WIP limit', () => {
      const { setLanes, moveTask } = useDashboardStore.getState();
      
      setLanes([
        { id: 'todo', title: '待办', taskIds: ['task-1'], wipLimit: 5, color: '#3b82f6' },
        { id: 'in-progress', title: '进行中', taskIds: ['task-2'], wipLimit: 3, color: '#f59e0b' },
      ]);
      
      const result = moveTask('task-1', 'todo', 'in-progress', 0);
      expect(result).toBe(true);
      
      const stateAfter = useDashboardStore.getState();
      const inProgressLane = stateAfter.lanes.find(l => l.id === 'in-progress');
      expect(inProgressLane?.taskIds).toContain('task-1');
    });
  });
});

describe('useDashboardStore - Filter Persistence', () => {
  const localStorageMock = (() => {
    let store: Record<string, string> = {};
    return {
      getItem: (key: string) => store[key] || null,
      setItem: (key: string, value: string) => {
        store[key] = value.toString();
      },
      removeItem: (key: string) => {
        delete store[key];
      },
      clear: () => {
        store = {};
      },
    };
  })();

  beforeEach(() => {
    Object.defineProperty(window, 'localStorage', {
      value: localStorageMock,
      writable: true,
    });
    localStorageMock.clear();
  });

  afterEach(() => {
    localStorageMock.clear();
  });

  describe('setFilters', () => {
    it('should update filters state', () => {
      const { setFilters, filters } = useDashboardStore.getState();
      
      expect(filters.searchText).toBe('');
      expect(filters.priority).toBe('all');
      expect(filters.assignee).toBe('all');
      expect(filters.tags).toEqual([]);
      
      setFilters({
        searchText: 'test',
        priority: 'high',
        assignee: '张三',
        tags: ['前端'],
      });
      
      const updatedState = useDashboardStore.getState();
      expect(updatedState.filters.searchText).toBe('test');
      expect(updatedState.filters.priority).toBe('high');
      expect(updatedState.filters.assignee).toBe('张三');
      expect(updatedState.filters.tags).toEqual(['前端']);
    });

    it('should partially update filters', () => {
      const { setFilters, filters } = useDashboardStore.getState();
      
      setFilters({
        searchText: 'partial',
      });
      
      const updatedState = useDashboardStore.getState();
      expect(updatedState.filters.searchText).toBe('partial');
      expect(updatedState.filters.priority).toBe('all');
      expect(updatedState.filters.assignee).toBe('all');
      expect(updatedState.filters.tags).toEqual([]);
    });
  });

  describe('resetFilters', () => {
    it('should reset filters to initial state', () => {
      const { setFilters, resetFilters, filters } = useDashboardStore.getState();
      
      setFilters({
        searchText: 'test',
        priority: 'high',
        assignee: '张三',
        tags: ['前端'],
      });
      
      const stateAfterSet = useDashboardStore.getState();
      expect(stateAfterSet.filters.searchText).toBe('test');
      
      resetFilters();
      
      const stateAfterReset = useDashboardStore.getState();
      expect(stateAfterReset.filters.searchText).toBe('');
      expect(stateAfterReset.filters.priority).toBe('all');
      expect(stateAfterReset.filters.assignee).toBe('all');
      expect(stateAfterReset.filters.tags).toEqual([]);
    });
  });

  describe('getFilteredTasks', () => {
    beforeEach(() => {
      useDashboardStore.setState({
        tasks: [
          { id: 'task-1', title: '设计用户认证模块', description: '实现登录功能', assignee: '张三', priority: 'high', tags: ['前端', '核心功能'], createdAt: '', updatedAt: '' },
          { id: 'task-2', title: 'API接口文档', description: '编写RESTful文档', assignee: '李四', priority: 'medium', tags: ['文档'], createdAt: '', updatedAt: '' },
          { id: 'task-3', title: '单元测试编写', description: '为核心逻辑写测试', assignee: '王五', priority: 'high', tags: ['测试', '质量保证'], createdAt: '', updatedAt: '' },
          { id: 'task-4', title: '性能优化', description: '优化页面加载速度', assignee: '张三', priority: 'low', tags: ['性能'], createdAt: '', updatedAt: '' },
        ],
      });
    });

    it('should return all tasks when no filters applied', () => {
      const { getFilteredTasks } = useDashboardStore.getState();
      
      const filtered = getFilteredTasks();
      expect(filtered).toHaveLength(4);
    });

    it('should filter by search text in title', () => {
      const { setFilters, getFilteredTasks } = useDashboardStore.getState();
      
      setFilters({ searchText: '测试' });
      
      const filtered = getFilteredTasks();
      expect(filtered).toHaveLength(1);
      expect(filtered[0].title).toBe('单元测试编写');
    });

    it('should filter by search text in description', () => {
      const { setFilters, getFilteredTasks } = useDashboardStore.getState();
      
      setFilters({ searchText: '登录' });
      
      const filtered = getFilteredTasks();
      expect(filtered).toHaveLength(1);
      expect(filtered[0].title).toBe('设计用户认证模块');
    });

    it('should filter by priority', () => {
      const { setFilters, getFilteredTasks } = useDashboardStore.getState();
      
      setFilters({ priority: 'high' });
      
      const filtered = getFilteredTasks();
      expect(filtered).toHaveLength(2);
      expect(filtered.every(t => t.priority === 'high')).toBe(true);
    });

    it('should filter by assignee', () => {
      const { setFilters, getFilteredTasks } = useDashboardStore.getState();
      
      setFilters({ assignee: '张三' });
      
      const filtered = getFilteredTasks();
      expect(filtered).toHaveLength(2);
      expect(filtered.every(t => t.assignee === '张三')).toBe(true);
    });

    it('should filter by tags', () => {
      const { setFilters, getFilteredTasks } = useDashboardStore.getState();
      
      setFilters({ tags: ['前端'] });
      
      const filtered = getFilteredTasks();
      expect(filtered).toHaveLength(1);
      expect(filtered[0].tags).toContain('前端');
    });

    it('should filter by multiple tags (OR logic)', () => {
      const { setFilters, getFilteredTasks } = useDashboardStore.getState();
      
      setFilters({ tags: ['前端', '测试'] });
      
      const filtered = getFilteredTasks();
      expect(filtered).toHaveLength(2);
    });

    it('should combine multiple filters (AND logic)', () => {
      const { setFilters, getFilteredTasks } = useDashboardStore.getState();
      
      setFilters({
        priority: 'high',
        assignee: '张三',
      });
      
      const filtered = getFilteredTasks();
      expect(filtered).toHaveLength(1);
      expect(filtered[0].priority).toBe('high');
      expect(filtered[0].assignee).toBe('张三');
    });

    it('should return empty array when no tasks match filters', () => {
      const { setFilters, getFilteredTasks } = useDashboardStore.getState();
      
      setFilters({ searchText: '不存在的任务' });
      
      const filtered = getFilteredTasks();
      expect(filtered).toHaveLength(0);
    });
  });

  describe('getLaneTasks', () => {
    beforeEach(() => {
      useDashboardStore.setState({
        lanes: [
          { id: 'todo', title: '待办', taskIds: ['task-1', 'task-2'], wipLimit: 5, color: '#3b82f6' },
          { id: 'in-progress', title: '进行中', taskIds: ['task-3'], wipLimit: 3, color: '#f59e0b' },
        ],
        tasks: [
          { id: 'task-1', title: 'Task 1', priority: 'high', tags: ['前端'], createdAt: '', updatedAt: '' },
          { id: 'task-2', title: 'Task 2', priority: 'medium', tags: ['文档'], createdAt: '', updatedAt: '' },
          { id: 'task-3', title: 'Task 3', priority: 'low', tags: ['测试'], createdAt: '', updatedAt: '' },
        ],
      });
    });

    it('should return tasks for specific lane', () => {
      const { getLaneTasks } = useDashboardStore.getState();
      
      const todoTasks = getLaneTasks('todo');
      expect(todoTasks).toHaveLength(2);
      expect(todoTasks.map(t => t.id)).toEqual(['task-1', 'task-2']);
      
      const inProgressTasks = getLaneTasks('in-progress');
      expect(inProgressTasks).toHaveLength(1);
      expect(inProgressTasks[0].id).toBe('task-3');
    });

    it('should return empty array for non-existent lane', () => {
      const { getLaneTasks } = useDashboardStore.getState();
      
      const tasks = getLaneTasks('non-existent');
      expect(tasks).toHaveLength(0);
    });

    it('should respect filters when returning lane tasks', () => {
      const { setFilters, getLaneTasks } = useDashboardStore.getState();
      
      setFilters({ tags: ['前端'] });
      
      const todoTasks = getLaneTasks('todo');
      expect(todoTasks).toHaveLength(1);
      expect(todoTasks[0].id).toBe('task-1');
    });
  });
});
