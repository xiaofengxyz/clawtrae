import { create } from 'zustand';
import { v4 as uuidv4 } from 'uuid';
import {
  Task,
  Swimlane,
  FilterCriteria,
  DashboardState,
  DashboardStore,
  defaultFilterCriteria,
  defaultSwimlanes,
  TaskStatus,
} from '../types';

export const STORAGE_KEYS = {
  SWIMLANES: 'dashboard_swimlanes',
  TASKS: 'dashboard_tasks',
  FILTERS: 'dashboard_filters',
};

const loadFromStorage = <T>(key: string, defaultValue: T): T => {
  try {
    const stored = localStorage.getItem(key);
    if (stored) {
      return JSON.parse(stored) as T;
    }
  } catch (error) {
    console.error(`Error loading ${key} from localStorage:`, error);
  }
  return defaultValue;
};

const saveToStorage = <T>(key: string, value: T): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error(`Error saving ${key} to localStorage:`, error);
    throw error;
  }
};

const parseDate = (value: unknown): Date | null => {
  if (value instanceof Date) {
    return value;
  }
  if (typeof value === 'string') {
    const parsed = new Date(value);
    if (!isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return null;
};

const mergeFilterCriteria = (stored: Partial<FilterCriteria>, defaults: FilterCriteria): FilterCriteria => {
  const merged: FilterCriteria = {
    searchText: typeof stored.searchText === 'string' ? stored.searchText : defaults.searchText,
    priorities: Array.isArray(stored.priorities) ? stored.priorities : defaults.priorities,
    tags: Array.isArray(stored.tags) ? stored.tags : defaults.tags,
    assignees: Array.isArray(stored.assignees) ? stored.assignees : defaults.assignees,
  };

  if (stored.dateRange && typeof stored.dateRange === 'object') {
    const start = parseDate((stored.dateRange as Record<string, unknown>).start);
    const end = parseDate((stored.dateRange as Record<string, unknown>).end);
    if (start && end) {
      merged.dateRange = { start, end };
    }
  }

  return merged;
};

const loadFiltersFromStorage = (): FilterCriteria => {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.FILTERS);
    if (stored) {
      const parsed = JSON.parse(stored) as Partial<FilterCriteria>;
      return mergeFilterCriteria(parsed, defaultFilterCriteria);
    }
  } catch (error) {
    console.error(`Error loading ${STORAGE_KEYS.FILTERS} from localStorage:`, error);
  }
  return { ...defaultFilterCriteria };
};

const createDefaultTasks = (): Record<string, Task> => {
  const tasks: Record<string, Task> = {};
  const now = new Date();

  const defaultTasks = [
    {
      id: uuidv4(),
      title: '实现用户认证功能',
      description: '实现登录、注册和密码重置功能',
      priority: 'high' as const,
      status: 'todo' as const,
      tags: ['安全', '用户管理'],
      createdAt: now,
      updatedAt: now,
      assignee: '张三',
      swimlaneId: 'todo',
    },
    {
      id: uuidv4(),
      title: '优化数据库查询性能',
      description: '分析慢查询并添加必要的索引',
      priority: 'medium' as const,
      status: 'in_progress' as const,
      tags: ['性能优化', '数据库'],
      createdAt: now,
      updatedAt: now,
      assignee: '李四',
      swimlaneId: 'in_progress',
    },
    {
      id: uuidv4(),
      title: '编写API文档',
      description: '使用OpenAPI规范编写API文档',
      priority: 'low' as const,
      status: 'review' as const,
      tags: ['文档'],
      createdAt: now,
      updatedAt: now,
      assignee: '王五',
      swimlaneId: 'review',
    },
  ];

  const updatedSwimlanes = { ...defaultSwimlanes };
  defaultTasks.forEach((task) => {
    tasks[task.id] = task;
    if (updatedSwimlanes[task.swimlaneId]) {
      updatedSwimlanes[task.swimlaneId] = {
        ...updatedSwimlanes[task.swimlaneId],
        taskIds: [...updatedSwimlanes[task.swimlaneId].taskIds, task.id],
      };
    }
  });

  saveToStorage(STORAGE_KEYS.SWIMLANES, updatedSwimlanes);
  saveToStorage(STORAGE_KEYS.TASKS, tasks);

  return tasks;
};

const getInitialState = (): DashboardState => {
  const savedSwimlanes = loadFromStorage<Record<string, Swimlane>>(
    STORAGE_KEYS.SWIMLANES,
    defaultSwimlanes
  );
  const savedTasks = loadFromStorage<Record<string, Task>>(STORAGE_KEYS.TASKS, {});
  const savedFilters = loadFiltersFromStorage();

  const tasks = Object.keys(savedTasks).length > 0 ? savedTasks : createDefaultTasks();

  return {
    swimlanes: savedSwimlanes,
    tasks,
    filters: savedFilters,
    selectedTaskId: null,
    loading: false,
    error: null,
  };
};

export const useDashboardStore = create<DashboardStore>((set, get) => ({
  ...getInitialState(),

  setSwimlanes: (swimlanes) => {
    set({ swimlanes });
    saveToStorage(STORAGE_KEYS.SWIMLANES, swimlanes);
  },

  setTasks: (tasks) => {
    set({ tasks });
    saveToStorage(STORAGE_KEYS.TASKS, tasks);
  },

  setFilters: (filters) => {
    const currentFilters = get().filters;
    const mergedPartial = { ...currentFilters, ...filters };
    const newFilters = mergeFilterCriteria(mergedPartial, defaultFilterCriteria);
    set({ filters: newFilters });
    saveToStorage(STORAGE_KEYS.FILTERS, newFilters);
  },

  selectTask: (taskId) => {
    set({ selectedTaskId: taskId });
  },

  moveTask: (taskId, fromSwimlaneId, toSwimlaneId, newIndex) => {
    const { swimlanes, tasks } = get();

    if (!swimlanes[fromSwimlaneId] || !swimlanes[toSwimlaneId]) {
      throw new Error('Invalid swimlane ID');
    }

    if (!tasks[taskId]) {
      throw new Error('Invalid task ID');
    }

    const fromSwimlane = swimlanes[fromSwimlaneId];
    const toSwimlane = swimlanes[toSwimlaneId];

    if (fromSwimlaneId !== toSwimlaneId) {
      const currentCount = toSwimlane.taskIds.length;
      const newCount = currentCount + 1;
      if (newCount > toSwimlane.wipLimit) {
        throw new Error(`WIP limit exceeded: target swimlane "${toSwimlane.name}" can have maximum ${toSwimlane.wipLimit} tasks`);
      }
    }

    const fromTaskIds = [...fromSwimlane.taskIds];
    const taskIndex = fromTaskIds.indexOf(taskId);
    if (taskIndex === -1) {
      throw new Error('Task not found in source swimlane');
    }

    fromTaskIds.splice(taskIndex, 1);

    const toTaskIds = [...toSwimlane.taskIds];
    toTaskIds.splice(newIndex, 0, taskId);

    const statusMap: Record<string, TaskStatus> = {
      todo: 'todo',
      in_progress: 'in_progress',
      review: 'review',
      done: 'done',
    };

    const updatedTasks = {
      ...tasks,
      [taskId]: {
        ...tasks[taskId],
        swimlaneId: toSwimlaneId,
        status: statusMap[toSwimlaneId] || toSwimlane.status,
        updatedAt: new Date(),
      },
    };

    const updatedSwimlanes = {
      ...swimlanes,
      [fromSwimlaneId]: {
        ...fromSwimlane,
        taskIds: fromTaskIds,
      },
      [toSwimlaneId]: {
        ...toSwimlane,
        taskIds: toTaskIds,
      },
    };

    const previousSwimlanes = { ...swimlanes };
    const previousTasks = { ...tasks };

    try {
      saveToStorage(STORAGE_KEYS.SWIMLANES, updatedSwimlanes);
      saveToStorage(STORAGE_KEYS.TASKS, updatedTasks);

      set({
        swimlanes: updatedSwimlanes,
        tasks: updatedTasks,
      });
    } catch (error) {
      console.error('Failed to save task move to storage, rolling back:', error);
      set({
        swimlanes: previousSwimlanes,
        tasks: previousTasks,
      });
      throw error;
    }
  },

  reorderTask: (swimlaneId, taskId, newIndex) => {
    const { swimlanes, tasks } = get();

    if (!swimlanes[swimlaneId]) {
      throw new Error('Invalid swimlane ID');
    }

    const swimlane = swimlanes[swimlaneId];
    const taskIds = [...swimlane.taskIds];
    const currentIndex = taskIds.indexOf(taskId);

    if (currentIndex === -1) {
      throw new Error('Task not found in swimlane');
    }

    if (currentIndex === newIndex) {
      return;
    }

    taskIds.splice(currentIndex, 1);
    taskIds.splice(newIndex, 0, taskId);

    const updatedSwimlanes = {
      ...swimlanes,
      [swimlaneId]: {
        ...swimlane,
        taskIds,
      },
    };

    const updatedTasks = {
      ...tasks,
      [taskId]: {
        ...tasks[taskId],
        updatedAt: new Date(),
      },
    };

    const previousSwimlanes = { ...swimlanes };
    const previousTasks = { ...tasks };

    try {
      saveToStorage(STORAGE_KEYS.SWIMLANES, updatedSwimlanes);
      saveToStorage(STORAGE_KEYS.TASKS, updatedTasks);

      set({
        swimlanes: updatedSwimlanes,
        tasks: updatedTasks,
      });
    } catch (error) {
      console.error('Failed to save task reorder to storage, rolling back:', error);
      set({
        swimlanes: previousSwimlanes,
        tasks: previousTasks,
      });
      throw error;
    }
  },

  addTask: (task) => {
    const { swimlanes, tasks } = get();
    const newTaskId = uuidv4();
    const now = new Date();

    const newTask: Task = {
      ...task,
      id: newTaskId,
      createdAt: now,
      updatedAt: now,
    };

    const targetSwimlane = swimlanes[newTask.swimlaneId];
    if (!targetSwimlane) {
      console.error('Invalid swimlane ID');
      throw new Error('Invalid swimlane ID');
    }

    const currentCount = targetSwimlane.taskIds.length;
    const newCount = currentCount + 1;
    if (newCount > targetSwimlane.wipLimit) {
      throw new Error(`WIP limit exceeded: swimlane "${targetSwimlane.name}" can have maximum ${targetSwimlane.wipLimit} tasks`);
    }

    const updatedSwimlanes = {
      ...swimlanes,
      [newTask.swimlaneId]: {
        ...targetSwimlane,
        taskIds: [...targetSwimlane.taskIds, newTaskId],
      },
    };

    const updatedTasks = {
      ...tasks,
      [newTaskId]: newTask,
    };

    const previousSwimlanes = { ...swimlanes };
    const previousTasks = { ...tasks };

    try {
      saveToStorage(STORAGE_KEYS.SWIMLANES, updatedSwimlanes);
      saveToStorage(STORAGE_KEYS.TASKS, updatedTasks);

      set({
        swimlanes: updatedSwimlanes,
        tasks: updatedTasks,
      });
    } catch (error) {
      console.error('Failed to save add task to storage, rolling back:', error);
      set({
        swimlanes: previousSwimlanes,
        tasks: previousTasks,
      });
      throw error;
    }
  },

  updateTask: (taskId, updates) => {
    const { tasks } = get();

    if (!tasks[taskId]) {
      console.error('Invalid task ID');
      return;
    }

    const updatedTask = {
      ...tasks[taskId],
      ...updates,
      updatedAt: new Date(),
    };

    const updatedTasks = {
      ...tasks,
      [taskId]: updatedTask,
    };

    set({ tasks: updatedTasks });
    saveToStorage(STORAGE_KEYS.TASKS, updatedTasks);
  },

  deleteTask: (taskId) => {
    const { swimlanes, tasks, selectedTaskId } = get();

    if (!tasks[taskId]) {
      console.error('Invalid task ID');
      return;
    }

    const task = tasks[taskId];
    const targetSwimlane = swimlanes[task.swimlaneId];

    if (!targetSwimlane) {
      console.error('Invalid swimlane ID');
      return;
    }

    const updatedTaskIds = targetSwimlane.taskIds.filter((id) => id !== taskId);
    const updatedSwimlanes = {
      ...swimlanes,
      [task.swimlaneId]: {
        ...targetSwimlane,
        taskIds: updatedTaskIds,
      },
    };

    const { [taskId]: removed, ...updatedTasks } = tasks;

    set({
      swimlanes: updatedSwimlanes,
      tasks: updatedTasks,
      selectedTaskId: selectedTaskId === taskId ? null : selectedTaskId,
    });

    saveToStorage(STORAGE_KEYS.SWIMLANES, updatedSwimlanes);
    saveToStorage(STORAGE_KEYS.TASKS, updatedTasks);
  },

  addSwimlane: (swimlane) => {
    const { swimlanes } = get();
    const newSwimlaneId = uuidv4();

    const maxOrder = Math.max(...Object.values(swimlanes).map((s) => s.order), 0);

    const newSwimlane: Swimlane = {
      ...swimlane,
      id: newSwimlaneId,
      taskIds: [],
      order: maxOrder + 1,
    };

    const updatedSwimlanes = {
      ...swimlanes,
      [newSwimlaneId]: newSwimlane,
    };

    set({ swimlanes: updatedSwimlanes });
    saveToStorage(STORAGE_KEYS.SWIMLANES, updatedSwimlanes);
  },

  updateSwimlane: (swimlaneId, updates) => {
    const { swimlanes } = get();

    if (!swimlanes[swimlaneId]) {
      console.error('Invalid swimlane ID');
      return;
    }

    const updatedSwimlane = {
      ...swimlanes[swimlaneId],
      ...updates,
    };

    const updatedSwimlanes = {
      ...swimlanes,
      [swimlaneId]: updatedSwimlane,
    };

    set({ swimlanes: updatedSwimlanes });
    saveToStorage(STORAGE_KEYS.SWIMLANES, updatedSwimlanes);
  },

  deleteSwimlane: (swimlaneId) => {
    const { swimlanes, tasks } = get();

    if (!swimlanes[swimlaneId]) {
      console.error('Invalid swimlane ID');
      return;
    }

    const swimlane = swimlanes[swimlaneId];

    if (swimlane.taskIds.length > 0) {
      console.error('Cannot delete swimlane with tasks');
      return;
    }

    const { [swimlaneId]: removed, ...updatedSwimlanes } = swimlanes;

    set({ swimlanes: updatedSwimlanes });
    saveToStorage(STORAGE_KEYS.SWIMLANES, updatedSwimlanes);
  },

  resetFilters: () => {
    set({ filters: defaultFilterCriteria });
    saveToStorage(STORAGE_KEYS.FILTERS, defaultFilterCriteria);
  },

  loadData: async () => {
    set({ loading: true, error: null });
    try {
      const savedSwimlanes = loadFromStorage<Record<string, Swimlane>>(
        STORAGE_KEYS.SWIMLANES,
        defaultSwimlanes
      );
      const savedTasks = loadFromStorage<Record<string, Task>>(STORAGE_KEYS.TASKS, {});
      const savedFilters = loadFiltersFromStorage();

      const tasks = Object.keys(savedTasks).length > 0 ? savedTasks : createDefaultTasks();

      set({
        swimlanes: savedSwimlanes,
        tasks,
        filters: savedFilters,
        loading: false,
      });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : '加载数据失败',
        loading: false,
      });
    }
  },

  saveData: async () => {
    const { swimlanes, tasks, filters } = get();
    try {
      saveToStorage(STORAGE_KEYS.SWIMLANES, swimlanes);
      saveToStorage(STORAGE_KEYS.TASKS, tasks);
      saveToStorage(STORAGE_KEYS.FILTERS, filters);
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : '保存数据失败',
      });
    }
  },

  setLoading: (loading) => {
    set({ loading });
  },

  setError: (error) => {
    set({ error });
  },

  clearError: () => {
    set({ error: null });
  },
}));

export const useFilteredTasks = () => {
  return useDashboardStore((state) => {
    const { tasks, filters, swimlanes } = state;

    const filteredTaskIds: Record<string, string[]> = {};

    Object.entries(swimlanes).forEach(([swimlaneId, swimlane]) => {
      filteredTaskIds[swimlaneId] = swimlane.taskIds.filter((taskId) => {
        const task = tasks[taskId];
        if (!task) return false;

        if (filters.searchText) {
          const searchLower = filters.searchText.toLowerCase();
          const matchesSearch =
            task.title.toLowerCase().includes(searchLower) ||
            (task.description && task.description.toLowerCase().includes(searchLower));
          if (!matchesSearch) return false;
        }

        if (filters.priorities.length > 0) {
          if (!filters.priorities.includes(task.priority)) return false;
        }

        if (filters.tags.length > 0) {
          const hasMatchingTag = filters.tags.some((tag) => task.tags.includes(tag));
          if (!hasMatchingTag) return false;
        }

        if (filters.assignees.length > 0) {
          if (!task.assignee || !filters.assignees.includes(task.assignee)) return false;
        }

        if (filters.dateRange) {
          const taskDate = task.dueDate || task.createdAt;
          if (
            taskDate < filters.dateRange.start ||
            taskDate > filters.dateRange.end
          ) {
            return false;
          }
        }

        return true;
      });
    });

    return {
      tasks,
      filteredTaskIds,
    };
  });
};
