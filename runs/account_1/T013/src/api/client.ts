import { Task, Lane, FilterConditions, ApiResponse } from '../types';

const API_BASE_URL = '/api';

export async function requestJson(path: string, options?: RequestInit) {
  const url = `${API_BASE_URL}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function getDashboardData(): Promise<ApiResponse<{ lanes: Lane[]; tasks: Task[] }>> {
  try {
    const data = await requestJson('/dashboard');
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : '获取看板数据失败' };
  }
}

export async function saveFilters(filters: FilterConditions): Promise<ApiResponse<FilterConditions>> {
  try {
    const data = await requestJson('/filters', {
      method: 'POST',
      body: JSON.stringify(filters),
    });
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : '保存筛选条件失败' };
  }
}

export async function getSavedFilters(): Promise<ApiResponse<FilterConditions>> {
  try {
    const data = await requestJson('/filters');
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : '获取筛选条件失败' };
  }
}

export async function moveTaskApi(
  taskId: string,
  fromLaneId: string,
  toLaneId: string,
  toIndex: number
): Promise<ApiResponse<boolean>> {
  try {
    const data = await requestJson('/tasks/move', {
      method: 'POST',
      body: JSON.stringify({ taskId, fromLaneId, toLaneId, toIndex }),
    });
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : '移动任务失败' };
  }
}

export async function updateTaskApi(taskId: string, updates: Partial<Task>): Promise<ApiResponse<Task>> {
  try {
    const data = await requestJson(`/tasks/${taskId}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : '更新任务失败' };
  }
}

export class MockApiService {
  private static delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private static shouldSimulateFailure(): boolean {
    try {
      return localStorage.getItem('mock-api-failure') === 'true';
    } catch {
      return false;
    }
  }

  static async getDashboardData(): Promise<ApiResponse<{ lanes: Lane[]; tasks: Task[] }>> {
    await this.delay(300);
    if (this.shouldSimulateFailure()) {
      return { success: false, error: '模拟API失败：获取看板数据失败' };
    }
    return { success: true, data: { lanes: [], tasks: [] } };
  }

  static async saveFilters(filters: FilterConditions): Promise<ApiResponse<FilterConditions>> {
    await this.delay(100);
    if (this.shouldSimulateFailure()) {
      return { success: false, error: '模拟API失败：保存筛选条件失败' };
    }
    try {
      localStorage.setItem('dashboard-filters-api', JSON.stringify(filters));
      return { success: true, data: filters };
    } catch (error) {
      return { success: false, error: '保存筛选条件失败' };
    }
  }

  static async getSavedFilters(): Promise<ApiResponse<FilterConditions>> {
    await this.delay(100);
    if (this.shouldSimulateFailure()) {
      return { success: false, error: '模拟API失败：获取筛选条件失败' };
    }
    try {
      const saved = localStorage.getItem('dashboard-filters-api');
      if (saved) {
        return { success: true, data: JSON.parse(saved) };
      }
      return { success: false, error: '未找到保存的筛选条件' };
    } catch (error) {
      return { success: false, error: '获取筛选条件失败' };
    }
  }

  static async moveTaskApi(
    taskId: string,
    fromLaneId: string,
    toLaneId: string,
    toIndex: number
  ): Promise<ApiResponse<boolean>> {
    await this.delay(200);
    if (this.shouldSimulateFailure()) {
      return { success: false, error: '模拟API失败：移动任务失败' };
    }
    return { success: true, data: true };
  }

  static async updateTaskApi(taskId: string, updates: Partial<Task>): Promise<ApiResponse<Task>> {
    await this.delay(150);
    if (this.shouldSimulateFailure()) {
      return { success: false, error: '模拟API失败：更新任务失败' };
    }
    return { success: true, data: { id: taskId, ...updates } as Task };
  }
}

export const apiService = {
  getDashboardData: MockApiService.getDashboardData,
  saveFilters: MockApiService.saveFilters,
  getSavedFilters: MockApiService.getSavedFilters,
  moveTask: MockApiService.moveTaskApi,
  updateTask: MockApiService.updateTaskApi,
};
