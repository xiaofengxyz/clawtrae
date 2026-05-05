import { useQuery, useMutation, UseQueryResult, UseMutationResult } from '@tanstack/react-query';
import {
  ReconciliationDifference,
  PaginatedResponse,
  DifferenceFilterParams,
  BatchOperationResult,
  ResolutionType,
  Id,
} from '../types';
import { reconciliationApi } from '../api';
import { queryKeys, invalidateDifferenceQueries, invalidateGroupQueries } from './queryClient';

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
    onSuccess: (_, { id }) => {
      invalidateDifferenceQueries();
    },
  });
};

export const useBatchMarkResolved = (): UseMutationResult<
  BatchOperationResult,
  Error,
  { ids: Id[]; resolutionType: ResolutionType; note?: string }
> => {
  return useMutation({
    mutationFn: (input) => reconciliationApi.batchMarkResolved(input),
    onSuccess: () => {
      invalidateDifferenceQueries();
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
        invalidateDifferenceQueries();
      }
    },
  });
};
