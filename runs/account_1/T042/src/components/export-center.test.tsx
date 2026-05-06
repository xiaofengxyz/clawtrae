import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ExportCenter from './export-center';

global.fetch = vi.fn();

describe('ExportCenter 组件', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  it('应渲染导出中心标题', () => {
    (global.fetch as any).mockResolvedValue({
      ok: true,
      json: async () => ({ tasks: [] }),
    });

    render(<ExportCenter />);

    expect(screen.getByText('报表导出中心')).toBeInTheDocument();
  });

  it('应显示加载状态', () => {
    (global.fetch as any).mockImplementation(
      () => new Promise(() => {})
    );

    render(<ExportCenter />);

    expect(screen.getByText('加载中...')).toBeInTheDocument();
  });

  it('应显示空任务列表', async () => {
    (global.fetch as any).mockResolvedValue({
      ok: true,
      json: async () => ({ tasks: [] }),
    });

    render(<ExportCenter />);

    await waitFor(() => {
      expect(screen.getByText('暂无导出任务')).toBeInTheDocument();
    });
  });

  it('应能选择导出类型', async () => {
    (global.fetch as any).mockResolvedValue({
      ok: true,
      json: async () => ({ tasks: [] }),
    });

    render(<ExportCenter />);

    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: 'TICKET' } });

    expect(select).toHaveValue('TICKET');
  });

  it('点击创建导出时应调用 API', async () => {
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
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    (global.fetch as any)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ tasks: [] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ task: mockTask }),
      });

    render(<ExportCenter />);

    await waitFor(() => {
      screen.getByText('暂无导出任务');
    });

    const createButton = screen.getByText('创建导出');
    fireEvent.click(createButton);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/export', expect.any(Object));
    });
  });

  it('创建失败时应显示错误提示', async () => {
    (global.fetch as any)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ tasks: [] }),
      })
      .mockResolvedValueOnce({
        ok: false,
        json: async () => ({ error: 'Failed' }),
      });

    render(<ExportCenter />);

    await waitFor(() => {
      screen.getByText('暂无导出任务');
    });

    const createButton = screen.getByText('创建导出');
    fireEvent.click(createButton);

    await waitFor(() => {
      expect(screen.getByText('创建导出任务失败')).toBeInTheDocument();
    });
  });

  it('创建成功时应显示成功提示', async () => {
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
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    (global.fetch as any)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ tasks: [] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ task: mockTask }),
      });

    render(<ExportCenter />);

    await waitFor(() => {
      screen.getByText('暂无导出任务');
    });

    const createButton = screen.getByText('创建导出');
    fireEvent.click(createButton);

    await waitFor(() => {
      expect(screen.getByText('导出任务已创建')).toBeInTheDocument();
    });
  });

  it('完成的任务应显示下载按钮', async () => {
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
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    (global.fetch as any).mockResolvedValue({
      ok: true,
      json: async () => ({ tasks: [mockTask] }),
    });

    render(<ExportCenter />);

    await waitFor(() => {
      expect(screen.getByText('下载')).toBeInTheDocument();
    });
  });

  it('失败的任务应显示错误信息', async () => {
    const mockTask = {
      id: 'task-1',
      userId: 'user-1',
      partnerId: 'partner-1',
      type: 'BILLING',
      status: 'FAILED',
      filters: {},
      fileName: null,
      fileUrl: null,
      errorMessage: 'Export failed',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    (global.fetch as any).mockResolvedValue({
      ok: true,
      json: async () => ({ tasks: [mockTask] }),
    });

    render(<ExportCenter />);

    await waitFor(() => {
      expect(screen.getByText('Export failed')).toBeInTheDocument();
    });
  });
});
