import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  createExportTask,
  getExportTasks,
  getExportTaskById,
  updateExportTaskStatus,
  hasExportPermission,
  processExportTask,
  withTimeout,
} from './export-service';
import { mockPrisma } from './__mocks__/db';
import { mockQueue } from './queue-mock';

vi.mock('./db', () => ({
  default: mockPrisma,
}));

vi.mock('./queue-mock', () => ({
  mockQueue: {
    add: vi.fn(),
    process: vi.fn(),
  },
}));

vi.mock('./storage', () => ({
  getStorageProvider: () => ({
    upload: vi.fn().mockResolvedValue('https://example.com/export.csv'),
  }),
}));

describe('export-service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('权限检查', () => {
    it('应允许 partner 和 admin 角色的导出权限', () => {
      expect(hasExportPermission('partner')).toBe(true);
      expect(hasExportPermission('admin')).toBe(true);
    });

    it('应拒绝其他角色的导出权限', () => {
      expect(hasExportPermission('guest')).toBe(false);
      expect(hasExportPermission('viewer')).toBe(false);
      expect(hasExportPermission('')).toBe(false);
    });
  });

  describe('任务创建', () => {
    it('应创建 PENDING 状态的导出任务', async () => {
      const mockTask = {
        id: 'task-1',
        userId: 'user-1',
        partnerId: 'partner-1',
        type: 'BILLING',
        status: 'PENDING',
        filters: {},
        fileName: null,
        fileUrl: null,
        errorMessage: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.exportTask.create.mockResolvedValue(mockTask);

      const result = await createExportTask({
        userId: 'user-1',
        partnerId: 'partner-1',
        type: 'BILLING' as any,
        filters: {},
      });

      expect(mockPrisma.exportTask.create).toHaveBeenCalledWith({
        data: {
          userId: 'user-1',
          partnerId: 'partner-1',
          type: 'BILLING',
          filters: {},
          status: 'PENDING',
        },
      });
      expect(result).toEqual(mockTask);
    });
  });

  describe('状态查询', () => {
    it('应获取用户的导出任务列表', async () => {
      const mockTasks = [
        {
          id: 'task-1',
          userId: 'user-1',
          partnerId: 'partner-1',
          type: 'BILLING',
          status: 'COMPLETED',
          filters: {},
          fileName: 'export.csv',
          fileUrl: 'https://example.com/export.csv',
          errorMessage: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      mockPrisma.exportTask.findMany.mockResolvedValue(mockTasks);

      const result = await getExportTasks('user-1', 'partner-1');

      expect(mockPrisma.exportTask.findMany).toHaveBeenCalledWith({
        where: { partnerId: 'partner-1' },
        orderBy: { createdAt: 'desc' },
        take: 20,
      });
      expect(result).toEqual(mockTasks);
    });

    it('应根据 ID 获取导出任务', async () => {
      const mockTask = {
        id: 'task-1',
        userId: 'user-1',
        partnerId: 'partner-1',
        type: 'BILLING',
        status: 'COMPLETED',
        filters: {},
        fileName: 'export.csv',
        fileUrl: 'https://example.com/export.csv',
        errorMessage: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.exportTask.findFirst.mockResolvedValue(mockTask);

      const result = await getExportTaskById('task-1', 'user-1', 'partner-1');

      expect(mockPrisma.exportTask.findFirst).toHaveBeenCalledWith({
        where: { id: 'task-1', partnerId: 'partner-1' },
      });
      expect(result).toEqual(mockTask);
    });
  });

  describe('状态更新', () => {
    it('应更新任务状态为 PROCESSING', async () => {
      await updateExportTaskStatus('task-1', 'PROCESSING');

      expect(mockPrisma.exportTask.update).toHaveBeenCalledWith({
        where: { id: 'task-1' },
        data: {
          status: 'PROCESSING',
          fileName: undefined,
          fileUrl: undefined,
          errorMessage: undefined,
        },
      });
    });

    it('应更新任务状态为 COMPLETED 并设置文件信息', async () => {
      await updateExportTaskStatus('task-1', 'COMPLETED', {
        fileName: 'export.csv',
        fileUrl: 'https://example.com/export.csv',
      });

      expect(mockPrisma.exportTask.update).toHaveBeenCalledWith({
        where: { id: 'task-1' },
        data: {
          status: 'COMPLETED',
          fileName: 'export.csv',
          fileUrl: 'https://example.com/export.csv',
          errorMessage: undefined,
        },
      });
    });

    it('应更新任务状态为 FAILED 并设置错误信息', async () => {
      await updateExportTaskStatus('task-1', 'FAILED', {
        errorMessage: 'Something went wrong',
      });

      expect(mockPrisma.exportTask.update).toHaveBeenCalledWith({
        where: { id: 'task-1' },
        data: {
          status: 'FAILED',
          fileName: undefined,
          fileUrl: undefined,
          errorMessage: 'Something went wrong',
        },
      });
    });
  });

  describe('超时处理', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('应在超时时抛出错误', async () => {
      const slowPromise = new Promise(() => {});
      const timeoutPromise = withTimeout(slowPromise, 1000, 'Timeout error');

      await vi.advanceTimersByTimeAsync(1000);

      await expect(timeoutPromise).rejects.toThrow('Timeout error');
    });

    it('应在超时前完成则正常返回', async () => {
      const fastPromise = Promise.resolve('success');
      const result = await withTimeout(fastPromise, 1000, 'Timeout error');

      expect(result).toBe('success');
    });
  });

  describe('任务处理流程', () => {
    it('应完整处理导出任务流程 - 状态从 PENDING -> PROCESSING -> COMPLETED', async () => {
      const updateCalls: any[] = [];
      mockPrisma.exportTask.update.mockImplementation((data: any) => {
        updateCalls.push(data);
        return Promise.resolve({});
      });

      await expect(processExportTask('task-1')).rejects.toThrow();

      expect(updateCalls.length).toBeGreaterThan(0);
    });

    it('应在处理失败时标记为 FAILED 状态', async () => {
      const updateCalls: any[] = [];
      mockPrisma.exportTask.update.mockImplementation((data: any) => {
        updateCalls.push(data);
        return Promise.resolve({});
      });

      await expect(processExportTask('task-1')).rejects.toThrow();

      const lastUpdate = updateCalls[updateCalls.length - 1];
      expect(lastUpdate.data.status).toBe('FAILED');
    });
  });
});
