import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from './route';
import * as exportService from '@/lib/export-service';

vi.mock('@/lib/export-service', () => ({
  getExportTaskById: vi.fn(),
  hasExportPermission: vi.fn(),
}));

describe('GET /api/export/download/[id]', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('应成功下载已完成的导出文件', async () => {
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

    vi.spyOn(exportService, 'hasExportPermission').mockReturnValue(true);
    vi.spyOn(exportService, 'getExportTaskById').mockResolvedValue(mockTask as any);

    const req = new NextRequest('http://localhost/api/export/download/task-1');

    const res = await GET(req, { params: { id: 'task-1' } });
    const content = await res.text();

    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('text/csv');
    expect(res.headers.get('Content-Disposition')).toContain('attachment');
    expect(content).toContain('invoice_id');
  });

  it('应在权限不足时返回 403', async () => {
    vi.spyOn(exportService, 'hasExportPermission').mockReturnValue(false);

    const req = new NextRequest('http://localhost/api/export/download/task-1');

    const res = await GET(req, { params: { id: 'task-1' } });
    const data = await res.json();

    expect(res.status).toBe(403);
    expect(data.error).toBe('Insufficient permissions');
  });

  it('应在任务不存在时返回 404', async () => {
    vi.spyOn(exportService, 'hasExportPermission').mockReturnValue(true);
    vi.spyOn(exportService, 'getExportTaskById').mockResolvedValue(null);

    const req = new NextRequest('http://localhost/api/export/download/task-1');

    const res = await GET(req, { params: { id: 'task-1' } });
    const data = await res.json();

    expect(res.status).toBe(404);
    expect(data.error).toBe('Export task not found');
  });

  it('应在任务未完成时返回 400', async () => {
    const mockTask = {
      id: 'task-1',
      userId: 'user-1',
      partnerId: 'partner-1',
      type: 'BILLING',
      status: 'PROCESSING',
      filters: {},
      fileName: null,
      fileUrl: null,
      errorMessage: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    vi.spyOn(exportService, 'hasExportPermission').mockReturnValue(true);
    vi.spyOn(exportService, 'getExportTaskById').mockResolvedValue(mockTask as any);

    const req = new NextRequest('http://localhost/api/export/download/task-1');

    const res = await GET(req, { params: { id: 'task-1' } });
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toBe('Export is not ready yet');
  });
});
