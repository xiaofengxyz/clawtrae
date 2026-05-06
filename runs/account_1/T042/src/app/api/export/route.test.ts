import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST, GET } from './route';
import * as exportService from '@/lib/export-service';

vi.mock('@/lib/export-service', () => ({
  createExportTask: vi.fn(),
  getExportTasks: vi.fn(),
  hasExportPermission: vi.fn(),
}));

describe('POST /api/export', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('应成功创建导出任务', async () => {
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

    vi.spyOn(exportService, 'hasExportPermission').mockReturnValue(true);
    vi.spyOn(exportService, 'createExportTask').mockResolvedValue(mockTask as any);

    const req = new NextRequest('http://localhost/api/export', {
      method: 'POST',
      body: JSON.stringify({
        type: 'BILLING',
        filters: {},
      }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(201);
    expect(data.task).toEqual(mockTask);
  });

  it('应在权限不足时返回 403', async () => {
    vi.spyOn(exportService, 'hasExportPermission').mockReturnValue(false);

    const req = new NextRequest('http://localhost/api/export', {
      method: 'POST',
      body: JSON.stringify({
        type: 'BILLING',
        filters: {},
      }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(403);
    expect(data.error).toBe('Insufficient permissions');
  });

  it('应在请求参数无效时返回 400', async () => {
    vi.spyOn(exportService, 'hasExportPermission').mockReturnValue(true);

    const req = new NextRequest('http://localhost/api/export', {
      method: 'POST',
      body: JSON.stringify({
        type: 'INVALID_TYPE',
        filters: {},
      }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toBe('Invalid request');
  });
});

describe('GET /api/export', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('应成功获取导出任务列表', async () => {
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

    vi.spyOn(exportService, 'hasExportPermission').mockReturnValue(true);
    vi.spyOn(exportService, 'getExportTasks').mockResolvedValue(mockTasks as any);

    const req = new NextRequest('http://localhost/api/export');

    const res = await GET(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.tasks).toEqual(mockTasks);
  });

  it('应在权限不足时返回 403', async () => {
    vi.spyOn(exportService, 'hasExportPermission').mockReturnValue(false);

    const req = new NextRequest('http://localhost/api/export');

    const res = await GET(req);
    const data = await res.json();

    expect(res.status).toBe(403);
    expect(data.error).toBe('Insufficient permissions');
  });
});
