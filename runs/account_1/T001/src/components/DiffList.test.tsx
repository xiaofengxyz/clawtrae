import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useDashboardStore } from '../state/useDashboardStore';
import { DiffList } from './DiffList';
import { ReconciliationDiff, Attachment } from '../types';

const createTestQueryClient = () => new QueryClient({
  defaultOptions: {
    queries: { retry: false },
    mutations: { retry: false },
  },
});

interface WrapperProps {
  children: React.ReactNode;
}

function Wrapper({ children }: WrapperProps) {
  const client = createTestQueryClient();
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const createMockDiff = (id: string, overrides?: Partial<ReconciliationDiff>): ReconciliationDiff => ({
  id,
  transactionId: `txn-${id}`,
  diffType: 'amount_mismatch',
  bookAmount: 100,
  bankAmount: 90,
  difference: 10,
  description: `Test diff ${id}`,
  status: 'pending',
  attachments: [],
  createdAt: '2024-01-01T00:00:00Z',
  updatedAt: '2024-01-01T00:00:00Z',
  ...overrides,
});

const mockDiffs: ReconciliationDiff[] = [
  createMockDiff('diff-1', { description: '差异记录 1', status: 'pending' }),
  createMockDiff('diff-2', { description: '差异记录 2', status: 'pending' }),
  createMockDiff('diff-3', { description: '差异记录 3', status: 'reviewed' }),
];

const mockApiResponse = {
  items: mockDiffs,
  total: 3,
  page: 1,
  pageSize: 50,
};

describe('DiffList - 批量失败提示', () => {
  let originalFetch: typeof fetch;

  beforeEach(() => {
    vi.useFakeTimers();
    originalFetch = global.fetch;
    useDashboardStore.setState({
      selectedDiffIds: [],
      toasts: [],
      diffFilter: {},
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    global.fetch = originalFetch;
  });

  it('批量更新全部成功时显示成功提示', async () => {
    global.fetch = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockApiResponse,
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: { updated: 2 },
        }),
      });

    render(
      <Wrapper>
        <DiffList onPreviewAttachment={vi.fn()} onCreateGroup={vi.fn()} />
      </Wrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('差异记录 1')).toBeInTheDocument();
    });

    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[1]);
    fireEvent.click(checkboxes[2]);

    expect(useDashboardStore.getState().selectedDiffIds).toEqual(['diff-1', 'diff-2']);

    const markResolvedButton = screen.getByText('标记已解决');
    fireEvent.click(markResolvedButton);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    const toasts = useDashboardStore.getState().toasts;
    expect(toasts.length).toBeGreaterThan(0);
    expect(toasts[0].type).toBe('success');
    expect(toasts[0].message).toContain('已批量处理 2 条记录');
  });

  it('批量更新全部失败时显示错误提示', async () => {
    global.fetch = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockApiResponse,
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: { updated: 0 },
        }),
      });

    render(
      <Wrapper>
        <DiffList onPreviewAttachment={vi.fn()} onCreateGroup={vi.fn()} />
      </Wrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('差异记录 1')).toBeInTheDocument();
    });

    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[1]);
    fireEvent.click(checkboxes[2]);

    const markResolvedButton = screen.getByText('标记已解决');
    fireEvent.click(markResolvedButton);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    const toasts = useDashboardStore.getState().toasts;
    expect(toasts.length).toBeGreaterThan(0);
    expect(toasts[0].type).toBe('error');
    expect(toasts[0].message).toContain('批量操作失败');
  });

  it('批量更新部分成功时显示警告提示', async () => {
    global.fetch = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockApiResponse,
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: { updated: 2 },
        }),
      });

    render(
      <Wrapper>
        <DiffList onPreviewAttachment={vi.fn()} onCreateGroup={vi.fn()} />
      </Wrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('差异记录 1')).toBeInTheDocument();
    });

    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[1]);
    fireEvent.click(checkboxes[2]);
    fireEvent.click(checkboxes[3]);

    expect(useDashboardStore.getState().selectedDiffIds).toEqual(['diff-1', 'diff-2', 'diff-3']);

    const markResolvedButton = screen.getByText('标记已解决');
    fireEvent.click(markResolvedButton);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    const toasts = useDashboardStore.getState().toasts;
    expect(toasts.length).toBeGreaterThan(0);
    expect(toasts[0].type).toBe('warning');
    expect(toasts[0].message).toContain('部分成功');
    expect(toasts[0].message).toContain('2/3');
  });

  it('网络错误时显示错误提示', async () => {
    global.fetch = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockApiResponse,
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: async () => 'Network error',
      });

    render(
      <Wrapper>
        <DiffList onPreviewAttachment={vi.fn()} onCreateGroup={vi.fn()} />
      </Wrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('差异记录 1')).toBeInTheDocument();
    });

    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[1]);

    const markResolvedButton = screen.getByText('标记已解决');
    fireEvent.click(markResolvedButton);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    const toasts = useDashboardStore.getState().toasts;
    expect(toasts.length).toBeGreaterThan(0);
    expect(toasts[0].type).toBe('error');
  });

  it('选择不同类型的差异记录创建分组时显示警告', async () => {
    const mixedTypeDiffs: ReconciliationDiff[] = [
      createMockDiff('diff-1', { diffType: 'amount_mismatch', description: '金额差异' }),
      createMockDiff('diff-2', { diffType: 'date_mismatch', description: '日期差异' }),
    ];

    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        items: mixedTypeDiffs,
        total: 2,
        page: 1,
        pageSize: 50,
      }),
    });

    render(
      <Wrapper>
        <DiffList onPreviewAttachment={vi.fn()} onCreateGroup={vi.fn()} />
      </Wrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('金额差异')).toBeInTheDocument();
    });

    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[1]);
    fireEvent.click(checkboxes[2]);

    const createGroupButton = screen.getByText('创建分组');
    fireEvent.click(createGroupButton);

    const toasts = useDashboardStore.getState().toasts;
    expect(toasts.length).toBeGreaterThan(0);
    expect(toasts[0].type).toBe('warning');
    expect(toasts[0].message).toContain('请选择相同类型的差异进行分组');
  });

  it('未选择任何记录时批量操作不执行', async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => mockApiResponse,
    });

    render(
      <Wrapper>
        <DiffList onPreviewAttachment={vi.fn()} onCreateGroup={vi.fn()} />
      </Wrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('差异记录 1')).toBeInTheDocument();
    });

    expect(useDashboardStore.getState().selectedDiffIds).toEqual([]);

    const markResolvedButton = screen.queryByText('标记已解决');
    expect(markResolvedButton).not.toBeInTheDocument();
  });

  it('单个更新成功时显示成功提示', async () => {
    global.fetch = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockApiResponse,
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: { ...mockDiffs[0], status: 'resolved' },
        }),
      });

    render(
      <Wrapper>
        <DiffList onPreviewAttachment={vi.fn()} onCreateGroup={vi.fn()} />
      </Wrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('差异记录 1')).toBeInTheDocument();
    });

    const statusSelects = screen.getAllByRole('combobox');
    fireEvent.change(statusSelects[0], { target: { value: 'resolved' } });

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    const toasts = useDashboardStore.getState().toasts;
    expect(toasts.length).toBeGreaterThan(0);
    expect(toasts[0].type).toBe('success');
    expect(toasts[0].message).toContain('状态已更新');
  });

  it('单个更新失败时显示错误提示', async () => {
    global.fetch = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockApiResponse,
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: async () => 'Update failed',
      });

    render(
      <Wrapper>
        <DiffList onPreviewAttachment={vi.fn()} onCreateGroup={vi.fn()} />
      </Wrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('差异记录 1')).toBeInTheDocument();
    });

    const statusSelects = screen.getAllByRole('combobox');
    fireEvent.change(statusSelects[0], { target: { value: 'resolved' } });

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    const toasts = useDashboardStore.getState().toasts;
    expect(toasts.length).toBeGreaterThan(0);
    expect(toasts[0].type).toBe('error');
  });
});

describe('DiffList - 边界验证', () => {
  let originalFetch: typeof fetch;

  beforeEach(() => {
    vi.useFakeTimers();
    originalFetch = global.fetch;
    useDashboardStore.setState({
      selectedDiffIds: [],
      toasts: [],
      diffFilter: {},
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    global.fetch = originalFetch;
  });

  it('空数据时显示空状态', async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        items: [],
        total: 0,
        page: 1,
        pageSize: 50,
      }),
    });

    render(
      <Wrapper>
        <DiffList onPreviewAttachment={vi.fn()} onCreateGroup={vi.fn()} />
      </Wrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('加载中...')).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.queryByText('加载中...')).not.toBeInTheDocument();
    });
  });

  it('加载失败时显示错误和重试按钮', async () => {
    global.fetch = vi.fn().mockRejectedValueOnce(new Error('Network error'));

    render(
      <Wrapper>
        <DiffList onPreviewAttachment={vi.fn()} onCreateGroup={vi.fn()} />
      </Wrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('加载失败:')).toBeInTheDocument();
    });

    expect(screen.getByText('重试')).toBeInTheDocument();
  });

  it('搜索过滤功能正常工作', async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => mockApiResponse,
    });

    render(
      <Wrapper>
        <DiffList onPreviewAttachment={vi.fn()} onCreateGroup={vi.fn()} />
      </Wrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('差异记录 1')).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText('搜索描述或ID...');
    fireEvent.change(searchInput, { target: { value: '差异记录 1' } });

    act(() => {
      vi.runAllTimers();
    });

    expect(screen.getByText('差异记录 1')).toBeInTheDocument();
  });

  it('状态过滤功能正常工作', async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => mockApiResponse,
    });

    render(
      <Wrapper>
        <DiffList onPreviewAttachment={vi.fn()} onCreateGroup={vi.fn()} />
      </Wrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('差异记录 1')).toBeInTheDocument();
    });

    const stateSelect = screen.getByLabelText('状态:');
    fireEvent.change(stateSelect, { target: { value: 'pending' } });

    expect(useDashboardStore.getState().diffFilter.status).toBe('pending');
  });

  it('全选/取消全选功能正常工作', async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => mockApiResponse,
    });

    render(
      <Wrapper>
        <DiffList onPreviewAttachment={vi.fn()} onCreateGroup={vi.fn()} />
      </Wrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('差异记录 1')).toBeInTheDocument();
    });

    const selectAllCheckbox = screen.getAllByRole('checkbox')[0];
    fireEvent.click(selectAllCheckbox);

    expect(useDashboardStore.getState().selectedDiffIds).toEqual(['diff-1', 'diff-2', 'diff-3']);

    fireEvent.click(selectAllCheckbox);

    expect(useDashboardStore.getState().selectedDiffIds).toEqual([]);
  });

  it('取消选择功能正常工作', async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => mockApiResponse,
    });

    render(
      <Wrapper>
        <DiffList onPreviewAttachment={vi.fn()} onCreateGroup={vi.fn()} />
      </Wrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('差异记录 1')).toBeInTheDocument();
    });

    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[1]);
    fireEvent.click(checkboxes[2]);

    expect(useDashboardStore.getState().selectedDiffIds).toEqual(['diff-1', 'diff-2']);

    const clearSelectionButton = screen.getByText('取消选择');
    fireEvent.click(clearSelectionButton);

    expect(useDashboardStore.getState().selectedDiffIds).toEqual([]);
  });
});
