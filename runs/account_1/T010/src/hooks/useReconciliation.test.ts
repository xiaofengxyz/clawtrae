import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor, act } from '@testing-library/react';
import React from 'react';
import { useBatchMarkResolved, useDifferences, useUpdateDifference } from './useReconciliation';
import { reconciliationApi } from '../api';
import { createMockDifferences, createMockPaginatedResponse } from '../test/fixtures';
import { ResolutionType, Id } from '../types';

vi.mock('../api', () => ({
  reconciliationApi: {
    getDifferences: vi.fn(),
    getDifference: vi.fn(),
    updateDifference: vi.fn(),
    batchMarkResolved: vi.fn(),
    batchMarkByRule: vi.fn(),
    getGroups: vi.fn(),
    getGroup: vi.fn(),
    createGroup: vi.fn(),
    updateGroup: vi.fn(),
    deleteGroup: vi.fn(),
    addDifferencesToGroup: vi.fn(),
    removeDifferencesFromGroup: vi.fn(),
    getRules: vi.fn(),
    getRule: vi.fn(),
    createRule: vi.fn(),
    updateRule: vi.fn(),
    deleteRule: vi.fn(),
    runRule: vi.fn(),
  },
}));

const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
      mutations: {
        retry: false,
      },
    },
  });

const wrapper = ({ children, queryClient }: { children: React.ReactNode; queryClient?: QueryClient }) => (
  <QueryClientProvider client={queryClient || createTestQueryClient()}>
    {children}
  </QueryClientProvider>
);

describe('useBatchMarkResolved - Optimistic Update and Rollback', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = createTestQueryClient();
  });

  afterEach(() => {
    queryClient.clear();
  });

  it('should perform optimistic update when mutation starts', async () => {
    const mockDifferences = createMockDifferences(3);
    const mockPaginatedResponse = createMockPaginatedResponse(mockDifferences);

    vi.mocked(reconciliationApi.getDifferences).mockResolvedValueOnce(mockPaginatedResponse);
    vi.mocked(reconciliationApi.batchMarkResolved).mockResolvedValueOnce({
      success: true,
      processed: 2,
      failed: 0,
      errors: [],
    });

    const { result } = renderHook(
      () => ({
        differences: useDifferences({ pageSize: 1000 }),
        mutation: useBatchMarkResolved(),
      }),
      {
        wrapper: ({ children }) => wrapper({ children, queryClient }),
      }
    );

    await waitFor(() => {
      expect(result.current.differences.isSuccess).toBe(true);
    });

    expect(result.current.differences.data?.data[0].status).toBe('open');
    expect(result.current.differences.data?.data[1].status).toBe('open');

    const idsToMark: Id[] = [mockDifferences[0].id, mockDifferences[1].id];
    
    await act(async () => {
      result.current.mutation.mutate({
        ids: idsToMark,
        resolutionType: 'ignore' as ResolutionType,
        note: 'Test note',
      });
    });

    const optimisticData = queryClient.getQueryData(['differences', 'list', { filters: { pageSize: 1000 } }]) as any;
    
    expect(optimisticData?.data[0].status).toBe('resolved');
    expect(optimisticData?.data[0].resolution?.type).toBe('ignore');
    expect(optimisticData?.data[1].status).toBe('resolved');
    expect(optimisticData?.data[2].status).toBe('open');
  });

  it('should rollback optimistic update when mutation fails', async () => {
    const mockDifferences = createMockDifferences(3);
    const mockPaginatedResponse = createMockPaginatedResponse(mockDifferences);

    vi.mocked(reconciliationApi.getDifferences).mockResolvedValueOnce(mockPaginatedResponse);
    vi.mocked(reconciliationApi.batchMarkResolved).mockRejectedValueOnce(
      new Error('Network error')
    );

    const { result } = renderHook(
      () => ({
        differences: useDifferences({ pageSize: 1000 }),
        mutation: useBatchMarkResolved(),
      }),
      {
        wrapper: ({ children }) => wrapper({ children, queryClient }),
      }
    );

    await waitFor(() => {
      expect(result.current.differences.isSuccess).toBe(true);
    });

    const originalData = result.current.differences.data;
    expect(originalData?.data[0].status).toBe('open');

    const idsToMark: Id[] = [mockDifferences[0].id];
    
    await act(async () => {
      try {
        await result.current.mutation.mutateAsync({
          ids: idsToMark,
          resolutionType: 'ignore' as ResolutionType,
        });
      } catch (e) {
        // Expected error
      }
    });

    await waitFor(() => {
      expect(result.current.mutation.isError).toBe(true);
    });

    const finalData = queryClient.getQueryData(['differences', 'list', { filters: { pageSize: 1000 } }]) as any;
    
    expect(finalData?.data[0].status).toBe('open');
    expect(finalData?.data[0].resolution).toBeUndefined();
  });

  it('should preserve original data when there is no cached data before mutation', async () => {
    const idsToMark: Id[] = ['non-existent-id'];
    
    vi.mocked(reconciliationApi.batchMarkResolved).mockRejectedValueOnce(
      new Error('Mutation failed')
    );

    const { result } = renderHook(() => useBatchMarkResolved(), {
      wrapper: ({ children }) => wrapper({ children, queryClient }),
    });

    await act(async () => {
      try {
        await result.current.mutateAsync({
          ids: idsToMark,
          resolutionType: 'adjustment' as ResolutionType,
        });
      } catch (e) {
        // Expected error
      }
    });

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });

    const cachedData = queryClient.getQueryData(['differences', 'list']);
    expect(cachedData).toBeUndefined();
  });
});

describe('useUpdateDifference - Optimistic Update and Rollback', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = createTestQueryClient();
  });

  afterEach(() => {
    queryClient.clear();
  });

  it('should perform optimistic update for single item', async () => {
    const mockDifferences = createMockDifferences(2);
    const mockPaginatedResponse = createMockPaginatedResponse(mockDifferences);

    vi.mocked(reconciliationApi.getDifferences).mockResolvedValueOnce(mockPaginatedResponse);
    vi.mocked(reconciliationApi.updateDifference).mockResolvedValueOnce({
      ...mockDifferences[0],
      description: 'Updated description',
      updatedAt: new Date().toISOString(),
    });

    const { result } = renderHook(
      () => ({
        differences: useDifferences({ pageSize: 1000 }),
        mutation: useUpdateDifference(),
      }),
      {
        wrapper: ({ children }) => wrapper({ children, queryClient }),
      }
    );

    await waitFor(() => {
      expect(result.current.differences.isSuccess).toBe(true);
    });

    await act(async () => {
      result.current.mutation.mutate({
        id: mockDifferences[0].id,
        data: { description: 'Updated description' },
      });
    });

    const optimisticData = queryClient.getQueryData(['differences', 'list', { filters: { pageSize: 1000 } }]) as any;
    
    expect(optimisticData?.data[0].description).toBe('Updated description');
  });

  it('should rollback optimistic update when single update fails', async () => {
    const mockDifferences = createMockDifferences(2);
    const originalDescription = mockDifferences[0].description;
    const mockPaginatedResponse = createMockPaginatedResponse(mockDifferences);

    vi.mocked(reconciliationApi.getDifferences).mockResolvedValueOnce(mockPaginatedResponse);
    vi.mocked(reconciliationApi.updateDifference).mockRejectedValueOnce(
      new Error('Update failed')
    );

    const { result } = renderHook(
      () => ({
        differences: useDifferences({ pageSize: 1000 }),
        mutation: useUpdateDifference(),
      }),
      {
        wrapper: ({ children }) => wrapper({ children, queryClient }),
      }
    );

    await waitFor(() => {
      expect(result.current.differences.isSuccess).toBe(true);
    });

    await act(async () => {
      try {
        await result.current.mutation.mutateAsync({
          id: mockDifferences[0].id,
          data: { description: 'Should be rolled back' },
        });
      } catch (e) {
        // Expected error
      }
    });

    await waitFor(() => {
      expect(result.current.mutation.isError).toBe(true);
    });

    const finalData = queryClient.getQueryData(['differences', 'list', { filters: { pageSize: 1000 } }]) as any;
    
    expect(finalData?.data[0].description).toBe(originalDescription);
  });
});
