import { describe, it, expect, beforeEach } from 'vitest';
import { useDashboardStore } from '../state/useDashboardStore';
import { createFullMockState, createMockTask, createMockSwimlane } from './mocks';

describe('WIP 限制测试', () => {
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

  describe('moveTask WIP 限制', () => {
    it('移动任务到已达到 WIP 限制的泳道应该失败', () => {
      const { swimlanes, tasks } = createFullMockState();
      
      const taskInTodo = createMockTask({ id: 'task-in-todo', swimlaneId: 'todo', title: '待办任务' });
      const task1 = createMockTask({ id: 'wip-task-1', swimlaneId: 'in_progress', title: '进行中任务1' });
      const task2 = createMockTask({ id: 'wip-task-2', swimlaneId: 'in_progress', title: '进行中任务2' });
      const task3 = createMockTask({ id: 'wip-task-3', swimlaneId: 'in_progress', title: '进行中任务3' });
      const task4 = createMockTask({ id: 'wip-task-4', swimlaneId: 'in_progress', title: '进行中任务4' });
      const task5 = createMockTask({ id: 'wip-task-5', swimlaneId: 'in_progress', title: '进行中任务5' });

      const updatedTasks = {
        ...tasks,
        [taskInTodo.id]: taskInTodo,
        [task1.id]: task1,
        [task2.id]: task2,
        [task3.id]: task3,
        [task4.id]: task4,
        [task5.id]: task5,
      };

      const updatedSwimlanes = {
        ...swimlanes,
        'todo': {
          ...swimlanes['todo'],
          taskIds: [taskInTodo.id],
        },
        'in_progress': {
          ...swimlanes['in_progress'],
          wipLimit: 5,
          taskIds: [task1.id, task2.id, task3.id, task4.id, task5.id],
        },
      };

      useDashboardStore.setState({ swimlanes: updatedSwimlanes, tasks: updatedTasks });

      const stateBefore = useDashboardStore.getState();
      expect(stateBefore.swimlanes['in_progress'].taskIds.length).toBe(5);
      expect(stateBefore.swimlanes['in_progress'].wipLimit).toBe(5);

      expect(() => {
        useDashboardStore.getState().moveTask(taskInTodo.id, 'todo', 'in_progress', 0);
      }).toThrow('WIP limit exceeded');

      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.swimlanes['todo'].taskIds).toContain(taskInTodo.id);
      expect(stateAfter.swimlanes['in_progress'].taskIds.length).toBe(5);
    });

    it('在同一泳道内移动任务不应该受 WIP 限制影响', () => {
      const { swimlanes, tasks } = createFullMockState();
      
      const task1 = createMockTask({ id: 'task-1', swimlaneId: 'todo', title: '任务1' });
      const task2 = createMockTask({ id: 'task-2', swimlaneId: 'todo', title: '任务2' });

      const updatedTasks = { ...tasks, [task1.id]: task1, [task2.id]: task2 };
      const updatedSwimlanes = {
        ...swimlanes,
        'todo': {
          ...swimlanes['todo'],
          wipLimit: 1,
          taskIds: [task1.id, task2.id],
        },
      };

      useDashboardStore.setState({ swimlanes: updatedSwimlanes, tasks: updatedTasks });

      const stateBefore = useDashboardStore.getState();
      expect(stateBefore.swimlanes['todo'].taskIds).toEqual([task1.id, task2.id]);

      useDashboardStore.getState().reorderTask('todo', task1.id, 1);

      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.swimlanes['todo'].taskIds).toEqual([task2.id, task1.id]);
    });

    it('移动任务到未达 WIP 限制的泳道应该成功', () => {
      const { swimlanes, tasks } = createFullMockState();
      
      const taskInTodo = createMockTask({ id: 'task-in-todo', swimlaneId: 'todo', title: '待办任务' });
      const taskInProgress = createMockTask({ id: 'task-in-progress', swimlaneId: 'in_progress', title: '进行中任务' });

      const updatedTasks = {
        ...tasks,
        [taskInTodo.id]: taskInTodo,
        [taskInProgress.id]: taskInProgress,
      };

      const updatedSwimlanes = {
        ...swimlanes,
        'todo': {
          ...swimlanes['todo'],
          taskIds: [taskInTodo.id],
        },
        'in_progress': {
          ...swimlanes['in_progress'],
          wipLimit: 5,
          taskIds: [taskInProgress.id],
        },
      };

      useDashboardStore.setState({ swimlanes: updatedSwimlanes, tasks: updatedTasks });

      useDashboardStore.getState().moveTask(taskInTodo.id, 'todo', 'in_progress', 0);

      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.swimlanes['todo'].taskIds).not.toContain(taskInTodo.id);
      expect(stateAfter.swimlanes['in_progress'].taskIds).toContain(taskInTodo.id);
      expect(stateAfter.tasks[taskInTodo.id].swimlaneId).toBe('in_progress');
    });
  });

  describe('addTask WIP 限制', () => {
    it('添加任务到已达到 WIP 限制的泳道应该失败', () => {
      const { swimlanes, tasks } = createFullMockState();
      
      const task1 = createMockTask({ id: 'task-1', swimlaneId: 'todo', title: '任务1' });
      const task2 = createMockTask({ id: 'task-2', swimlaneId: 'todo', title: '任务2' });

      const updatedTasks = { ...tasks, [task1.id]: task1, [task2.id]: task2 };
      const updatedSwimlanes = {
        ...swimlanes,
        'todo': {
          ...swimlanes['todo'],
          wipLimit: 2,
          taskIds: [task1.id, task2.id],
        },
      };

      useDashboardStore.setState({ swimlanes: updatedSwimlanes, tasks: updatedTasks });

      const stateBefore = useDashboardStore.getState();
      expect(stateBefore.swimlanes['todo'].taskIds.length).toBe(2);

      const newTask = {
        title: '新任务',
        description: '测试添加任务',
        priority: 'medium' as const,
        status: 'todo' as const,
        tags: ['测试'],
        swimlaneId: 'todo',
        assignee: '测试用户',
      };

      expect(() => {
        useDashboardStore.getState().addTask(newTask);
      }).toThrow('WIP limit exceeded');

      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.swimlanes['todo'].taskIds.length).toBe(2);
    });

    it('添加任务到未达 WIP 限制的泳道应该成功', () => {
      const { swimlanes, tasks } = createFullMockState();
      
      useDashboardStore.setState({ swimlanes, tasks });

      const stateBefore = useDashboardStore.getState();
      const beforeCount = stateBefore.swimlanes['todo'].taskIds.length;

      const newTask = {
        title: '新任务',
        description: '测试添加任务',
        priority: 'high' as const,
        status: 'todo' as const,
        tags: ['新增'],
        swimlaneId: 'todo',
        assignee: '张三',
      };

      useDashboardStore.getState().addTask(newTask);

      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.swimlanes['todo'].taskIds.length).toBe(beforeCount + 1);
    });

    it('WIP 限制为 0 时不允许添加任务', () => {
      const swimlanes = {
        'empty': createMockSwimlane({
          id: 'empty',
          name: '空泳道',
          status: 'todo',
          wipLimit: 0,
          taskIds: [],
        }),
      };

      useDashboardStore.setState({
        swimlanes,
        tasks: {},
        filters: { searchText: '', priorities: [], tags: [], assignees: [] },
        selectedTaskId: null,
        loading: false,
        error: null,
      });

      const newTask = {
        title: '新任务',
        description: '测试添加任务',
        priority: 'low' as const,
        status: 'todo' as const,
        tags: ['测试'],
        swimlaneId: 'empty',
        assignee: '测试用户',
      };

      expect(() => {
        useDashboardStore.getState().addTask(newTask);
      }).toThrow('WIP limit exceeded');
    });
  });

  describe('WIP 限制边界情况', () => {
    it('WIP 限制应该只影响跨泳道移动', () => {
      const { swimlanes, tasks } = createFullMockState();
      
      const task1 = createMockTask({ id: 'task-1', swimlaneId: 'review', title: '审核任务1' });
      const task2 = createMockTask({ id: 'task-2', swimlaneId: 'review', title: '审核任务2' });
      const task3 = createMockTask({ id: 'task-3', swimlaneId: 'review', title: '审核任务3' });
      const task4 = createMockTask({ id: 'task-4', swimlaneId: 'in_progress', title: '进行中任务' });

      const updatedTasks = {
        ...tasks,
        [task1.id]: task1,
        [task2.id]: task2,
        [task3.id]: task3,
        [task4.id]: task4,
      };

      const updatedSwimlanes = {
        ...swimlanes,
        'review': {
          ...swimlanes['review'],
          wipLimit: 3,
          taskIds: [task1.id, task2.id, task3.id],
        },
        'in_progress': {
          ...swimlanes['in_progress'],
          taskIds: [task4.id],
        },
      };

      useDashboardStore.setState({ swimlanes: updatedSwimlanes, tasks: updatedTasks });

      const stateBefore = useDashboardStore.getState();
      expect(stateBefore.swimlanes['review'].taskIds.length).toBe(3);
      expect(stateBefore.swimlanes['review'].wipLimit).toBe(3);

      expect(() => {
        useDashboardStore.getState().moveTask(task4.id, 'in_progress', 'review', 0);
      }).toThrow('WIP limit exceeded');

      const stateAfter = useDashboardStore.getState();
      expect(stateAfter.swimlanes['in_progress'].taskIds).toContain(task4.id);
      expect(stateAfter.swimlanes['review'].taskIds.length).toBe(3);
    });
  });
});
