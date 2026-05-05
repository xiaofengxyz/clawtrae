import { QueryClient, QueryKey, UseMutationOptions, UseQueryOptions } from '@tanstack/react-query';
import { ApiError, getErrorMessage, isApiError } from '../types';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
      retry: (failureCount, error) => {
        if (failureCount >= 3) return false;
        if (isApiError(error)) {
          if (error.statusCode >= 400 && error.statusCode < 500) return false;
        }
        return true;
      },
      refetchOnWindowFocus: false,
      refetchOnMount: true,
      refetchOnReconnect: true,
    },
    mutations: {
      retry: 0,
    },
  },
});

export const queryKeys = {
  transactions: {
    all: ['transactions'] as const,
    lists: () => [...queryKeys.transactions.all, 'list'] as const,
    list: (filters?: Record<string, unknown>) => [...queryKeys.transactions.lists(), { filters }] as const,
    details: () => [...queryKeys.transactions.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.transactions.details(), id] as const,
  },
  differences: {
    all: ['differences'] as const,
    lists: () => [...queryKeys.differences.all, 'list'] as const,
    list: (filters?: Record<string, unknown>) => [...queryKeys.differences.lists(), { filters }] as const,
    details: () => [...queryKeys.differences.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.differences.details(), id] as const,
  },
  groups: {
    all: ['groups'] as const,
    lists: () => [...queryKeys.groups.all, 'list'] as const,
    details: () => [...queryKeys.groups.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.groups.details(), id] as const,
  },
  rules: {
    all: ['rules'] as const,
    lists: () => [...queryKeys.rules.all, 'list'] as const,
    details: () => [...queryKeys.rules.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.rules.details(), id] as const,
  },
  attachments: {
    all: ['attachments'] as const,
    lists: () => [...queryKeys.attachments.all, 'list'] as const,
    list: (filters?: { relatedEntityType?: string; relatedEntityId?: string }) => 
      [...queryKeys.attachments.lists(), { filters }] as const,
    details: () => [...queryKeys.attachments.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.attachments.details(), id] as const,
  },
  stats: {
    all: ['stats'] as const,
    dashboard: () => [...queryKeys.stats.all, 'dashboard'] as const,
    chart: (type: string) => [...queryKeys.stats.all, 'chart', type] as const,
  },
};

export type QueryKeys = typeof queryKeys;

export const createQueryOptions = <TData, TError = ApiError>(
  queryKey: QueryKey,
  queryFn: () => Promise<TData>,
  options?: Omit<UseQueryOptions<TData, TError, TData, QueryKey>, 'queryKey' | 'queryFn'>
): UseQueryOptions<TData, TError, TData, QueryKey> => {
  return {
    queryKey,
    queryFn,
    ...options,
  };
};

export const createMutationOptions = <TData, TVariables, TError = ApiError, TContext = unknown>(
  options: Omit<UseMutationOptions<TData, TError, TVariables, TContext>, 'mutationFn'> & {
    mutationFn: (variables: TVariables) => Promise<TData>;
    onSuccess?: (data: TData, variables: TVariables, context?: TContext) => void | Promise<void>;
    onError?: (error: TError, variables: TVariables, context?: TContext) => void | Promise<void>;
  }
): UseMutationOptions<TData, TError, TVariables, TContext> => {
  return options;
};

export const handleQueryError = (error: unknown): { message: string; code?: string } => {
  if (isApiError(error)) {
    return {
      message: error.message,
      code: error.code,
    };
  }
  return {
    message: getErrorMessage(error),
  };
};

export const invalidateAllQueries = (): Promise<void> => {
  return queryClient.invalidateQueries();
};

export const invalidateTransactionQueries = (): Promise<void> => {
  return queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all });
};

export const invalidateDifferenceQueries = (): Promise<void> => {
  return queryClient.invalidateQueries({ queryKey: queryKeys.differences.all });
};

export const invalidateGroupQueries = (): Promise<void> => {
  return queryClient.invalidateQueries({ queryKey: queryKeys.groups.all });
};

export const invalidateRuleQueries = (): Promise<void> => {
  return queryClient.invalidateQueries({ queryKey: queryKeys.rules.all });
};

export const invalidateAttachmentQueries = (): Promise<void> => {
  return queryClient.invalidateQueries({ queryKey: queryKeys.attachments.all });
};
