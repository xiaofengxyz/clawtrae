import { Task, Swimlane, FilterCriteria, TaskPriority, TaskStatus } from '../types';
import { v4 as uuidv4 } from 'uuid';

export const createMockTask = (overrides: Partial<Task> = {}): Task => {
  const now = new Date();
  return {
    id: uuidv4(),
    title: '测试任务',
    description: '这是一个测试任务',
    priority: 'medium',
    status: 'todo',
    tags: ['测试'],
    createdAt: now,
    updatedAt: now,
    assignee: '测试用户',
    swimlaneId: 'todo',
    ...overrides,
  };
};

export const createMockSwimlane = (overrides: Partial<Swimlane> = {}): Swimlane => {
  return {
    id: uuidv4(),
    name: '测试泳道',
    status: 'todo',
    wipLimit: 10,
    taskIds: [],
    order: 0,
    ...overrides,
  };
};

export const createMockFilterCriteria = (overrides: Partial<FilterCriteria> = {}): FilterCriteria => {
  return {
    searchText: '',
    priorities: [],
    tags: [],
    assignees: [],
    ...overrides,
  };
};

export const createMockTasks = (count: number): Record<string, Task> => {
  const tasks: Record<string, Task> = {};
  for (let i = 0; i < count; i++) {
    const task = createMockTask({
      title: `测试任务 ${i + 1}`,
      priority: (['low', 'medium', 'high', 'urgent'] as TaskPriority[])[i % 4],
      status: (['todo', 'in_progress', 'review', 'done'] as TaskStatus[])[i % 4],
      tags: [`标签${i + 1}`],
      assignee: `用户${(i % 3) + 1}`,
    });
    tasks[task.id] = task;
  }
  return tasks;
};

export const createMockSwimlanes = (): Record<string, Swimlane> => {
  return {
    'todo': createMockSwimlane({
      id: 'todo',
      name: '待办',
      status: 'todo',
      wipLimit: 10,
      order: 0,
      taskIds: [],
    }),
    'in_progress': createMockSwimlane({
      id: 'in_progress',
      name: '进行中',
      status: 'in_progress',
      wipLimit: 5,
      order: 1,
      taskIds: [],
    }),
    'review': createMockSwimlane({
      id: 'review',
      name: '审核中',
      status: 'review',
      wipLimit: 3,
      order: 2,
      taskIds: [],
    }),
    'done': createMockSwimlane({
      id: 'done',
      name: '已完成',
      status: 'done',
      wipLimit: 20,
      order: 3,
      taskIds: [],
    }),
  };
};

export const createFullMockState = () => {
  const swimlanes = createMockSwimlanes();
  const tasks: Record<string, Task> = {};
  
  const task1 = createMockTask({ 
    id: 'task-1',
    title: '实现用户认证', 
    priority: 'high', 
    status: 'todo', 
    swimlaneId: 'todo',
    tags: ['安全', '核心'],
    assignee: '张三'
  });
  const task2 = createMockTask({ 
    id: 'task-2',
    title: '优化数据库查询', 
    priority: 'medium', 
    status: 'in_progress', 
    swimlaneId: 'in_progress',
    tags: ['性能'],
    assignee: '李四'
  });
  const task3 = createMockTask({ 
    id: 'task-3',
    title: '编写API文档', 
    priority: 'low', 
    status: 'review', 
    swimlaneId: 'review',
    tags: ['文档'],
    assignee: '王五'
  });

  tasks[task1.id] = task1;
  tasks[task2.id] = task2;
  tasks[task3.id] = task3;

  swimlanes['todo'] = { ...swimlanes['todo'], taskIds: [task1.id] };
  swimlanes['in_progress'] = { ...swimlanes['in_progress'], taskIds: [task2.id] };
  swimlanes['review'] = { ...swimlanes['review'], taskIds: [task3.id] };

  const filters = createMockFilterCriteria();

  return { swimlanes, tasks, filters };
};
