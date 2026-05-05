import { useQuery, useMutation, UseQueryResult, UseMutationResult, QueryClient } from '@tanstack/react-query';
import {
  ReconciliationDifference,
  PaginatedResponse,
  DifferenceFilterParams,
  BatchOperationResult,
  ResolutionType,
  Id,
  DifferenceStatus,
} from '../types';
import { reconciliationApi } from '../api';
import { queryKeys, queryClient } from './queryClient';

export interface OptimisticUpdateContext {
  previousData?: unknown;
}

const getOptimisticDifferenceUpdate = (
  ids: Id[],
  resolutionType: ResolutionType,
  note?: string
): Partial<ReconciliationDifference> => ({
  status: 'resolved' as DifferenceStatus,
  resolution: {
    type: resolutionType,
    note,
    resolvedBy: '当前用户',
    resolvedAt: new Date().toISOString(),
  },
  updatedAt: new Date().toISOString(),
});

const applyOptimisticUpdateToList = (
  data: PaginatedResponse<ReconciliationDifference> | undefined,
  ids: Id[],
  update: Partial<ReconciliationDifference>
): PaginatedResponse<ReconciliationDifference> | undefined => {
  if (!data) return undefined;
  return {
    ...data,
    data: data.data.map((item) =>
      ids.includes(item.id) ? { ...item, ...update } : item
    ),
  };
};

const performOptimisticUpdate = async (
  client: QueryClient,
  ids: Id[],
  update: Partial<ReconciliationDifference>
): Promise<OptimisticUpdateContext> => {
  await client.cancelQueries({ queryKey: queryKeys.differences.all });

  const previousData = client.getQueryData(queryKeys.differences.list());

  client.setQueryData(
    queryKeys.differences.list(),
    (oldData: PaginatedResponse<ReconciliationDifference> | undefined) =>
      applyOptimisticUpdateToList(oldData, ids, update)
  );

  return { previousData };
};

const rollbackOptimisticUpdate = (
  client: QueryClient,
  context: OptimisticUpdateContext | undefined
) => {
  if (context?.previousData) {
    client.setQueryData(queryKeys.differences.list(), context.previousData);
  }
};

export const useDifferences = (
  params?: DifferenceFilterParams & { page?: number; pageSize?: number }
): UseQueryResult<PaginatedResponse<ReconciliationDifference>> => {
  return useQuery({
    queryKey: queryKeys.differences.list(params),
    queryFn: () => reconciliationApi.getDifferences(params),
  });
};

export const useDifference = (id: Id): UseQueryResult<ReconciliationDifference> => {
  return useQuery({
    queryKey: queryKeys.differences.detail(id),
    queryFn: () => reconciliationApi.getDifference(id),
    enabled: !!id,
  });
};

export const useUpdateDifference = (): UseMutationResult<
  ReconciliationDifference,
  Error,
  { id: Id; data: Partial<ReconciliationDifference> }
> => {
  return useMutation({
    mutationFn: ({ id, data }) => reconciliationApi.updateDifference(id, data),
    onMutate: async ({ id, data }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.differences.all });

      const previousData = queryClient.getQueryData(queryKeys.differences.list());

      queryClient.setQueryData(
        queryKeys.differences.list(),
        (oldData: PaginatedResponse<ReconciliationDifference> | undefined) => {
          if (!oldData) return undefined;
          return {
            ...oldData,
            data: oldData.data.map((item) =>
              item.id === id ? { ...item, ...data, updatedAt: new Date().toISOString() } : item
            ),
          };
        }
      );

      return { previousData };
    },
    onError: (_, __, context) => {
      if (context?.previousData) {
        queryClient.setQueryData(queryKeys.differences.list(), context.previousData);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.differences.all });
    },
  });
};

export const useBatchMarkResolved = (): UseMutationResult<
  BatchOperationResult,
  Error,
  { ids: Id[]; resolutionType: ResolutionType; note?: string },
  OptimisticUpdateContext
> => {
  return useMutation({
    mutationFn: (input) => reconciliationApi.batchMarkResolved(input),
    onMutate: async ({ ids, resolutionType, note }) => {
      const update = getOptimisticDifferenceUpdate(ids, resolutionType, note);
      return performOptimisticUpdate(queryClient, ids, update);
    },
    onError: (_, __, context) => {
      rollbackOptimisticUpdate(queryClient, context);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.differences.all });
    },
  });
};

export const useBatchMarkByRule = (): UseMutationResult<
  BatchOperationResult,
  Error,
  { ruleId: Id; dryRun?: boolean }
> => {
  return useMutation({
    mutationFn: (input) => reconciliationApi.batchMarkByRule(input),
    onSuccess: (_, variables) => {
      if (!variables.dryRun) {
        queryClient.invalidateQueries({ queryKey: queryKeys.differences.all });
      }
    },
  });
};
