import { ApiError, Task, Swimlane, FilterCriteria } from '../types';

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export const validateTask = (task: Partial<Task>): void => {
  if (task.title !== undefined) {
    if (typeof task.title !== 'string' || task.title.trim() === '') {
      throw new ValidationError('任务标题不能为空');
    }
    if (task.title.length > 200) {
      throw new ValidationError('任务标题不能超过200个字符');
    }
  }

  if (task.description !== undefined && task.description !== null) {
    if (typeof task.description !== 'string') {
      throw new ValidationError('任务描述必须是字符串');
    }
    if (task.description.length > 2000) {
      throw new ValidationError('任务描述不能超过2000个字符');
    }
  }

  if (task.priority !== undefined) {
    const validPriorities = ['low', 'medium', 'high', 'urgent'];
    if (!validPriorities.includes(task.priority)) {
      throw new ValidationError(`优先级必须是以下之一: ${validPriorities.join(', ')}`);
    }
  }

  if (task.status !== undefined) {
    const validStatuses = ['todo', 'in_progress', 'review', 'done'];
    if (!validStatuses.includes(task.status)) {
      throw new ValidationError(`状态必须是以下之一: ${validStatuses.join(', ')}`);
    }
  }

  if (task.tags !== undefined) {
    if (!Array.isArray(task.tags)) {
      throw new ValidationError('标签必须是数组');
    }
    const hasInvalidTag = task.tags.some(
      (tag) => typeof tag !== 'string' || tag.trim() === ''
    );
    if (hasInvalidTag) {
      throw new ValidationError('所有标签必须是非空字符串');
    }
  }

  if (task.assignee !== undefined && task.assignee !== null) {
    if (typeof task.assignee !== 'string' || task.assignee.trim() === '') {
      throw new ValidationError('负责人必须是非空字符串');
    }
  }

  if (task.dueDate !== undefined && task.dueDate !== null) {
    if (!(task.dueDate instanceof Date)) {
      throw new ValidationError('截止日期必须是有效的日期对象');
    }
  }

  if (task.swimlaneId !== undefined) {
    if (typeof task.swimlaneId !== 'string' || task.swimlaneId.trim() === '') {
      throw new ValidationError('泳道ID必须是非空字符串');
    }
  }
};

export const validateSwimlane = (swimlane: Partial<Swimlane>): void => {
  if (swimlane.name !== undefined) {
    if (typeof swimlane.name !== 'string' || swimlane.name.trim() === '') {
      throw new ValidationError('泳道名称不能为空');
    }
    if (swimlane.name.length > 50) {
      throw new ValidationError('泳道名称不能超过50个字符');
    }
  }

  if (swimlane.status !== undefined) {
    const validStatuses = ['todo', 'in_progress', 'review', 'done'];
    if (!validStatuses.includes(swimlane.status)) {
      throw new ValidationError(`状态必须是以下之一: ${validStatuses.join(', ')}`);
    }
  }

  if (swimlane.wipLimit !== undefined) {
    if (typeof swimlane.wipLimit !== 'number' || swimlane.wipLimit < 0) {
      throw new ValidationError('WIP限制必须是大于等于0的数字');
    }
    if (!Number.isInteger(swimlane.wipLimit)) {
      throw new ValidationError('WIP限制必须是整数');
    }
  }

  if (swimlane.order !== undefined) {
    if (typeof swimlane.order !== 'number') {
      throw new ValidationError('顺序必须是数字');
    }
  }
};

export const validateFilterCriteria = (filters: Partial<FilterCriteria>): void => {
  if (filters.searchText !== undefined) {
    if (typeof filters.searchText !== 'string') {
      throw new ValidationError('搜索文本必须是字符串');
    }
  }

  if (filters.priorities !== undefined) {
    if (!Array.isArray(filters.priorities)) {
      throw new ValidationError('优先级筛选必须是数组');
    }
    const validPriorities = ['low', 'medium', 'high', 'urgent'];
    const hasInvalidPriority = filters.priorities.some(
      (p) => !validPriorities.includes(p)
    );
    if (hasInvalidPriority) {
      throw new ValidationError(`优先级必须是以下之一: ${validPriorities.join(', ')}`);
    }
  }

  if (filters.tags !== undefined) {
    if (!Array.isArray(filters.tags)) {
      throw new ValidationError('标签筛选必须是数组');
    }
    const hasInvalidTag = filters.tags.some(
      (tag) => typeof tag !== 'string' || tag.trim() === ''
    );
    if (hasInvalidTag) {
      throw new ValidationError('所有标签必须是非空字符串');
    }
  }

  if (filters.assignees !== undefined) {
    if (!Array.isArray(filters.assignees)) {
      throw new ValidationError('负责人筛选必须是数组');
    }
    const hasInvalidAssignee = filters.assignees.some(
      (a) => typeof a !== 'string' || a.trim() === ''
    );
    if (hasInvalidAssignee) {
      throw new ValidationError('所有负责人必须是非空字符串');
    }
  }

  if (filters.dateRange !== undefined && filters.dateRange !== null) {
    if (
      typeof filters.dateRange !== 'object' ||
      !(filters.dateRange.start instanceof Date) ||
      !(filters.dateRange.end instanceof Date)
    ) {
      throw new ValidationError('日期范围必须包含有效的开始和结束日期');
    }
    if (filters.dateRange.start > filters.dateRange.end) {
      throw new ValidationError('开始日期不能晚于结束日期');
    }
  }
};

export const handleApiError = (error: unknown): ApiError => {
  if (error instanceof ValidationError) {
    return {
      message: error.message,
      code: 'VALIDATION_ERROR',
    };
  }

  if (error instanceof Error) {
    return {
      message: error.message,
    };
  }

  return {
    message: '发生未知错误',
    code: 'UNKNOWN_ERROR',
  };
};

export async function requestJson(path: string) {
  try {
    const res = await fetch(path);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return res.json();
  } catch (error) {
    throw handleApiError(error);
  }
}

export const localStorageApi = {
  async load<T>(key: string, defaultValue: T): Promise<T> {
    try {
      const stored = localStorage.getItem(key);
      if (stored) {
        return JSON.parse(stored) as T;
      }
    } catch (error) {
      console.error(`Error loading ${key} from localStorage:`, error);
    }
    return defaultValue;
  },

  async save<T>(key: string, value: T): Promise<void> {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      console.error(`Error saving ${key} to localStorage:`, error);
      throw handleApiError(error);
    }
  },

  async remove(key: string): Promise<void> {
    try {
      localStorage.removeItem(key);
    } catch (error) {
      console.error(`Error removing ${key} from localStorage:`, error);
      throw handleApiError(error);
    }
  },
};
