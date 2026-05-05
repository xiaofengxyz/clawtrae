import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { useDashboardStore } from '../state/useDashboardStore';
import { createFullMockState, createMockTask } from './mocks';
import { STORAGE_KEYS } from '../state/useDashboardStore';

describe('拖拽回滚机制测试', () => {
  beforeEach(() => {
    useDashboardStore.setState({
      swimlanes: {},
      tasks: {},
      filters: { searchText: '', priorities: [], tags: [], assignees: [] },
      selectedTaskId: null,
      loading: false,
      error: null,
    });
    localStorage.clear();
  });

  describe('moveTask 回滚', () => {
    it('正常情况下应该成功移动任务', () => {
      const { swimlanes, tasks } = createFullMockState();
      useDashboardStore.setState({ swimlanes, tasks });

      const taskId = 'task-1';
      const fromSwimlaneId = 'todo';
      const toSwimlaneId = 'in_progress';

      const stateBefore = useDashboardStore.getState();
      expect(stateBefore.swimlanes['todo'].taskIds).toContain(taskId);
      expect(stateBefore.swimlanes['in_progress'].taskIds).not.toContain(taskId);

      useDashboardStore.getState().moveTask(taskId, fromSwimlaneId, toSwimlaneId, 0);

      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.swimlanes['todo'].taskIds).not.toContain(taskId);
      expect(stateAfter.swimlanes['in_progress'].taskIds).toContain(taskId);
      expect(stateAfter.tasks[taskId].swimlaneId).toBe(toSwimlaneId);
    });

    it('当 localStorage 保存失败时应该回滚任务移动', () => {
      const { swimlanes, tasks } = createFullMockState();
      useDashboardStore.setState({ swimlanes, tasks });

      const taskId = 'task-1';
      const fromSwimlaneId = 'todo';
      const toSwimlaneId = 'in_progress';

      const originalSetItem = localStorage.setItem;
      localStorage.setItem = vi.fn().mockImplementation((key) => {
        if (key === STORAGE_KEYS.SWIMLANES) {
          throw new Error('Storage quota exceeded');
        }
        originalSetItem.call(localStorage, key, '');
      });

      const stateBefore = { ...useDashboardStore.getState() };

      expect(() => {
        useDashboardStore.getState().moveTask(taskId, fromSwimlaneId, toSwimlaneId, 0);
      }).toThrow('Storage quota exceeded');

      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.swimlanes['todo'].taskIds).toContain(taskId);
      expect(stateAfter.swimlanes['in_progress'].taskIds).not.toContain(taskId);
      expect(stateAfter.tasks[taskId].swimlaneId).toBe(fromSwimlaneId);

      localStorage.setItem = originalSetItem;
    });

    it('无效的泳道 ID 应该抛出错误', () => {
      const { swimlanes, tasks } = createFullMockState();
      useDashboardStore.setState({ swimlanes, tasks });

      expect(() => {
        useDashboardStore.getState().moveTask('task-1', 'invalid-swimlane', 'in_progress', 0);
      }).toThrow('Invalid swimlane ID');

      expect(() => {
        useDashboardStore.getState().moveTask('task-1', 'todo', 'invalid-swimlane', 0);
      }).toThrow('Invalid swimlane ID');
    });

    it('无效的任务 ID 应该抛出错误', () => {
      const { swimlanes, tasks } = createFullMockState();
      useDashboardStore.setState({ swimlanes, tasks });

      expect(() => {
        useDashboardStore.getState().moveTask('invalid-task-id', 'todo', 'in_progress', 0);
      }).toThrow('Invalid task ID');
    });
  });

  describe('reorderTask 回滚', () => {
    it('正常情况下应该成功重新排序任务', () => {
      const { swimlanes, tasks } = createFullMockState();
      
      const taskA = createMockTask({ id: 'task-a', title: '任务A', swimlaneId: 'todo' });
      const taskB = createMockTask({ id: 'task-b', title: '任务B', swimlaneId: 'todo' });
      const taskC = createMockTask({ id: 'task-c', title: '任务C', swimlaneId: 'todo' });

      const updatedTasks = { ...tasks, [taskA.id]: taskA, [taskB.id]: taskB, [taskC.id]: taskC };
      const updatedSwimlanes = {
        ...swimlanes,
        'todo': {
          ...swimlanes['todo'],
          taskIds: [taskA.id, taskB.id, taskC.id],
        },
      };

      useDashboardStore.setState({ swimlanes: updatedSwimlanes, tasks: updatedTasks });

      const stateBefore = useDashboardStore.getState();
      expect(stateBefore.swimlanes['todo'].taskIds).toEqual([taskA.id, taskB.id, taskC.id]);

      useDashboardStore.getState().reorderTask('todo', taskA.id, 2);

      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.swimlanes['todo'].taskIds).toEqual([taskB.id, taskC.id, taskA.id]);
    });

    it('当 localStorage 保存失败时应该回滚任务排序', () => {
      const { swimlanes, tasks } = createFullMockState();
      
      const taskA = createMockTask({ id: 'task-a', title: '任务A', swimlaneId: 'todo' });
      const taskB = createMockTask({ id: 'task-b', title: '任务B', swimlaneId: 'todo' });

      const updatedTasks = { ...tasks, [taskA.id]: taskA, [taskB.id]: taskB };
      const updatedSwimlanes = {
        ...swimlanes,
        'todo': {
          ...swimlanes['todo'],
          taskIds: [taskA.id, taskB.id],
        },
      };

      useDashboardStore.setState({ swimlanes: updatedSwimlanes, tasks: updatedTasks });

      const originalSetItem = localStorage.setItem;
      localStorage.setItem = vi.fn().mockImplementation((key) => {
        if (key === STORAGE_KEYS.SWIMLANES) {
          throw new Error('Storage quota exceeded');
        }
        originalSetItem.call(localStorage, key, '');
      });

      expect(() => {
        useDashboardStore.getState().reorderTask('todo', taskA.id, 1);
      }).toThrow('Storage quota exceeded');

      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.swimlanes['todo'].taskIds).toEqual([taskA.id, taskB.id]);

      localStorage.setItem = originalSetItem;
    });

    it('相同位置的排序应该不执行任何操作', () => {
      const { swimlanes, tasks } = createFullMockState();
      useDashboardStore.setState({ swimlanes, tasks });

      const taskId = 'task-1';
      const swimlaneId = 'todo';
      const currentIndex = swimlanes[swimlaneId].taskIds.indexOf(taskId);

      const stateBefore = { ...useDashboardStore.getState() };
      useDashboardStore.getState().reorderTask(swimlaneId, taskId, currentIndex);
      
      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.swimlanes[swimlaneId].taskIds).toEqual(stateBefore.swimlanes[swimlaneId].taskIds);
    });
  });
});
