import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { renderHook, waitFor, act } from '@testing-library/react';
import React from 'react';
import { useUpdateDiff, useBatchUpdateDiffs, queryKeys } from './useApi';
import { ReconciliationDiff, PaginatedResponse } from '../types';

const createTestQueryClient = () => new QueryClient({
  defaultOptions: {
    queries: { retry: false },
    mutations: { retry: false },
  },
});

interface WrapperProps {
  children: React.ReactNode;
  queryClient?: QueryClient;
}

function Wrapper({ children, queryClient }: WrapperProps) {
  const client = queryClient || createTestQueryClient();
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

const createMockPaginatedResponse = (items: ReconciliationDiff[]): PaginatedResponse<ReconciliationDiff> => ({
  items,
  total: items.length,
  page: 1,
  pageSize: 50,
});

describe('useUpdateDiff - 乐观更新回滚', () => {
  let originalFetch: typeof fetch;
  let queryClient: QueryClient;

  beforeEach(() => {
    originalFetch = global.fetch;
    queryClient = createTestQueryClient();
    vi.useFakeTimers();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.useRealTimers();
  });

  it('mutation 成功时保持乐观更新', async () => {
    const mockDiffs = [
      createMockDiff('diff-1', { status: 'pending' }),
      createMockDiff('diff-2', { status: 'pending' }),
    ];

    queryClient.setQueryData(queryKeys.reconciliationDiffs, createMockPaginatedResponse(mockDiffs));

    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        data: { ...mockDiffs[0], status: 'resolved' },
      }),
    });

    const { result } = renderHook(() => useUpdateDiff(), {
      wrapper: ({ children }) => <Wrapper queryClient={queryClient}>{children}</Wrapper>,
    });

    await act(async () => {
      result.current.mutate({
        id: 'diff-1',
        updates: { status: 'resolved' },
      });
    });

    const afterMutateData = queryClient.getQueryData<PaginatedResponse<ReconciliationDiff>>(queryKeys.reconciliationDiffs);
    expect(afterMutateData?.items[0].status).toBe('resolved');

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    const finalData = queryClient.getQueryData<PaginatedResponse<ReconciliationDiff>>(queryKeys.reconciliationDiffs);
    expect(finalData?.items[0].status).toBe('resolved');
  });

  it('mutation 失败时回滚到之前的状态', async () => {
    const mockDiffs = [
      createMockDiff('diff-1', { status: 'pending' }),
      createMockDiff('diff-2', { status: 'pending' }),
    ];

    queryClient.setQueryData(queryKeys.reconciliationDiffs, createMockPaginatedResponse(mockDiffs));

    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 500,
      text: async () => 'Server error',
    });

    const { result } = renderHook(() => useUpdateDiff(), {
      wrapper: ({ children }) => <Wrapper queryClient={queryClient}>{children}</Wrapper>,
    });

    await act(async () => {
      result.current.mutate({
        id: 'diff-1',
        updates: { status: 'resolved' },
      });
    });

    const afterMutateData = queryClient.getQueryData<PaginatedResponse<ReconciliationDiff>>(queryKeys.reconciliationDiffs);
    expect(afterMutateData?.items[0].status).toBe('resolved');

    await waitFor(() => expect(result.current.isError).toBe(true));

    const rolledBackData = queryClient.getQueryData<PaginatedResponse<ReconciliationDiff>>(queryKeys.reconciliationDiffs);
    expect(rolledBackData?.items[0].status).toBe('pending');
    expect(rolledBackData?.items[1].status).toBe('pending');
  });

  it('只更新匹配 ID 的项目', async () => {
    const mockDiffs = [
      createMockDiff('diff-1', { status: 'pending' }),
      createMockDiff('diff-2', { status: 'reviewed' }),
      createMockDiff('diff-3', { status: 'pending' }),
    ];

    queryClient.setQueryData(queryKeys.reconciliationDiffs, createMockPaginatedResponse(mockDiffs));

    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        data: { ...mockDiffs[1], status: 'resolved' },
      }),
    });

    const { result } = renderHook(() => useUpdateDiff(), {
      wrapper: ({ children }) => <Wrapper queryClient={queryClient}>{children}</Wrapper>,
    });

    await act(async () => {
      result.current.mutate({
        id: 'diff-2',
        updates: { status: 'resolved' },
      });
    });

    const afterMutateData = queryClient.getQueryData<PaginatedResponse<ReconciliationDiff>>(queryKeys.reconciliationDiffs);
    expect(afterMutateData?.items[0].status).toBe('pending');
    expect(afterMutateData?.items[1].status).toBe('resolved');
    expect(afterMutateData?.items[2].status).toBe('pending');

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });

  it('失败时调用用户提供的 onError 回调', async () => {
    const onErrorMock = vi.fn();
    const mockDiffs = [createMockDiff('diff-1', { status: 'pending' })];

    queryClient.setQueryData(queryKeys.reconciliationDiffs, createMockPaginatedResponse(mockDiffs));

    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 500,
      text: async () => 'Update failed',
    });

    const { result } = renderHook(() => useUpdateDiff({ onError: onErrorMock }), {
      wrapper: ({ children }) => <Wrapper queryClient={queryClient}>{children}</Wrapper>,
    });

    await act(async () => {
      result.current.mutate({
        id: 'diff-1',
        updates: { status: 'resolved' },
      });
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(onErrorMock).toHaveBeenCalled();
  });
});

describe('useBatchUpdateDiffs - 乐观更新回滚', () => {
  let originalFetch: typeof fetch;
  let queryClient: QueryClient;

  beforeEach(() => {
    originalFetch = global.fetch;
    queryClient = createTestQueryClient();
    vi.useFakeTimers();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.useRealTimers();
  });

  it('批量更新成功时保持乐观更新', async () => {
    const mockDiffs = [
      createMockDiff('diff-1', { status: 'pending' }),
      createMockDiff('diff-2', { status: 'pending' }),
      createMockDiff('diff-3', { status: 'reviewed' }),
    ];

    queryClient.setQueryData(queryKeys.reconciliationDiffs, createMockPaginatedResponse(mockDiffs));

    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        data: { updated: 2 },
      }),
    });

    const { result } = renderHook(() => useBatchUpdateDiffs(), {
      wrapper: ({ children }) => <Wrapper queryClient={queryClient}>{children}</Wrapper>,
    });

    await act(async () => {
      result.current.mutate({
        ids: ['diff-1', 'diff-2'],
        updates: { status: 'resolved' },
      });
    });

    const afterMutateData = queryClient.getQueryData<PaginatedResponse<ReconciliationDiff>>(queryKeys.reconciliationDiffs);
    expect(afterMutateData?.items[0].status).toBe('resolved');
    expect(afterMutateData?.items[1].status).toBe('resolved');
    expect(afterMutateData?.items[2].status).toBe('reviewed');

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });

  it('批量更新失败时回滚所有匹配 ID 的项目', async () => {
    const mockDiffs = [
      createMockDiff('diff-1', { status: 'pending' }),
      createMockDiff('diff-2', { status: 'pending' }),
      createMockDiff('diff-3', { status: 'reviewed' }),
    ];

    queryClient.setQueryData(queryKeys.reconciliationDiffs, createMockPaginatedResponse(mockDiffs));

    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 500,
      text: async () => 'Batch update failed',
    });

    const { result } = renderHook(() => useBatchUpdateDiffs(), {
      wrapper: ({ children }) => <Wrapper queryClient={queryClient}>{children}</Wrapper>,
    });

    await act(async () => {
      result.current.mutate({
        ids: ['diff-1', 'diff-2'],
        updates: { status: 'resolved' },
      });
    });

    const afterMutateData = queryClient.getQueryData<PaginatedResponse<ReconciliationDiff>>(queryKeys.reconciliationDiffs);
    expect(afterMutateData?.items[0].status).toBe('resolved');
    expect(afterMutateData?.items[1].status).toBe('resolved');

    await waitFor(() => expect(result.current.isError).toBe(true));

    const rolledBackData = queryClient.getQueryData<PaginatedResponse<ReconciliationDiff>>(queryKeys.reconciliationDiffs);
    expect(rolledBackData?.items[0].status).toBe('pending');
    expect(rolledBackData?.items[1].status).toBe('pending');
    expect(rolledBackData?.items[2].status).toBe('reviewed');
  });

  it('空 ID 列表不执行任何更新', async () => {
    const mockDiffs = [
      createMockDiff('diff-1', { status: 'pending' }),
      createMockDiff('diff-2', { status: 'pending' }),
    ];

    queryClient.setQueryData(queryKeys.reconciliationDiffs, createMockPaginatedResponse(mockDiffs));

    const { result } = renderHook(() => useBatchUpdateDiffs(), {
      wrapper: ({ children }) => <Wrapper queryClient={queryClient}>{children}</Wrapper>,
    });

    await act(async () => {
      result.current.mutate({
        ids: [],
        updates: { status: 'resolved' },
      });
    });

    const data = queryClient.getQueryData<PaginatedResponse<ReconciliationDiff>>(queryKeys.reconciliationDiffs);
    expect(data?.items.every(d => d.status === 'pending')).toBe(true);
  });
});
