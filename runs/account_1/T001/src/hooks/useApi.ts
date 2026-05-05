import { useQuery, useMutation, useQueryClient, UseQueryOptions, UseMutationOptions } from '@tanstack/react-query';
import {
  transactionApi,
  reconciliationDiffApi,
  diffGroupApi,
  attachmentApi,
  processingRuleApi,
} from '../api/client';
import {
  Transaction,
  ReconciliationDiff,
  DiffGroup,
  Attachment,
  ProcessingRule,
  PaginatedResponse,
  ApiResponse,
} from '../types';

export const queryKeys = {
  transactions: ['transactions'] as const,
  transaction: (id: string) => ['transactions', id] as const,
  reconciliationDiffs: ['reconciliationDiffs'] as const,
  reconciliationDiff: (id: string) => ['reconciliationDiffs', id] as const,
  diffGroups: ['diffGroups'] as const,
  diffGroup: (id: string) => ['diffGroups', id] as const,
  attachments: ['attachments'] as const,
  attachment: (id: string) => ['attachments', id] as const,
  processingRules: ['processingRules'] as const,
  processingRule: (id: string) => ['processingRules', id] as const,
};

export function useTransactions(
  params?: {
    page?: number;
    pageSize?: number;
    status?: Transaction['status'];
    startDate?: string;
    endDate?: string;
  },
  options?: Omit<UseQueryOptions<PaginatedResponse<Transaction>, Error>, 'queryKey' | 'queryFn'>
) {
  return useQuery({
    queryKey: [...queryKeys.transactions, params],
    queryFn: () => transactionApi.getTransactions(params),
    ...options,
  });
}

export function useTransaction(
  id: string,
  options?: Omit<UseQueryOptions<ApiResponse<Transaction>, Error>, 'queryKey' | 'queryFn'>
) {
  return useQuery({
    queryKey: queryKeys.transaction(id),
    queryFn: () => transactionApi.getTransaction(id),
    enabled: !!id,
    ...options,
  });
}

export function useReconciliationDiffs(
  params?: {
    page?: number;
    pageSize?: number;
    status?: ReconciliationDiff['status'];
    diffType?: ReconciliationDiff['diffType'];
    groupId?: string;
    startDate?: string;
    endDate?: string;
  },
  options?: Omit<UseQueryOptions<PaginatedResponse<ReconciliationDiff>, Error>, 'queryKey' | 'queryFn'>
) {
  return useQuery({
    queryKey: [...queryKeys.reconciliationDiffs, params],
    queryFn: () => reconciliationDiffApi.getDiffs(params),
    ...options,
  });
}

export function useReconciliationDiff(
  id: string,
  options?: Omit<UseQueryOptions<ApiResponse<ReconciliationDiff>, Error>, 'queryKey' | 'queryFn'>
) {
  return useQuery({
    queryKey: queryKeys.reconciliationDiff(id),
    queryFn: () => reconciliationDiffApi.getDiff(id),
    enabled: !!id,
    ...options,
  });
}

export function useUpdateDiff(options?: UseMutationOptions<ApiResponse<ReconciliationDiff>, Error, { id: string; updates: Partial<Pick<ReconciliationDiff, 'status' | 'notes' | 'groupId'>> }>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, updates }: { id: string; updates: Partial<Pick<ReconciliationDiff, 'status' | 'notes' | 'groupId'>> }) =>
      reconciliationDiffApi.updateDiff(id, updates),
    onMutate: async ({ id, updates }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.reconciliationDiffs });
      
      const previousDiffs = queryClient.getQueryData<PaginatedResponse<ReconciliationDiff>>(queryKeys.reconciliationDiffs);
      
      if (previousDiffs) {
        queryClient.setQueryData<PaginatedResponse<ReconciliationDiff>>(
          queryKeys.reconciliationDiffs,
          {
            ...previousDiffs,
            items: previousDiffs.items.map((diff) =>
              diff.id === id ? { ...diff, ...updates } : diff
            ),
          }
        );
      }
      
      return { previousDiffs };
    },
    onError: (err, variables, context) => {
      if (context?.previousDiffs) {
        queryClient.setQueryData(queryKeys.reconciliationDiffs, context.previousDiffs);
      }
      options?.onError?.(err, variables, context);
    },
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.reconciliationDiffs });
      options?.onSuccess?.(data, variables, context);
    },
    ...options,
  });
}

export function useBatchUpdateDiffs(options?: UseMutationOptions<ApiResponse<{ updated: number }>, Error, { ids: string[]; updates: Partial<Pick<ReconciliationDiff, 'status' | 'groupId'>> }>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ ids, updates }: { ids: string[]; updates: Partial<Pick<ReconciliationDiff, 'status' | 'groupId'>> }) =>
      reconciliationDiffApi.batchUpdateDiffs(ids, updates),
    onMutate: async ({ ids, updates }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.reconciliationDiffs });
      
      const previousDiffs = queryClient.getQueryData<PaginatedResponse<ReconciliationDiff>>(queryKeys.reconciliationDiffs);
      
      if (previousDiffs) {
        queryClient.setQueryData<PaginatedResponse<ReconciliationDiff>>(
          queryKeys.reconciliationDiffs,
          {
            ...previousDiffs,
            items: previousDiffs.items.map((diff) =>
              ids.includes(diff.id) ? { ...diff, ...updates } : diff
            ),
          }
        );
      }
      
      return { previousDiffs };
    },
    onError: (err, variables, context) => {
      if (context?.previousDiffs) {
        queryClient.setQueryData(queryKeys.reconciliationDiffs, context.previousDiffs);
      }
      options?.onError?.(err, variables, context);
    },
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.reconciliationDiffs });
      options?.onSuccess?.(data, variables, context);
    },
    ...options,
  });
}

export function useDiffGroups(
  params?: {
    page?: number;
    pageSize?: number;
    status?: DiffGroup['status'];
    diffType?: ReconciliationDiff['diffType'];
  },
  options?: Omit<UseQueryOptions<PaginatedResponse<DiffGroup>, Error>, 'queryKey' | 'queryFn'>
) {
  return useQuery({
    queryKey: [...queryKeys.diffGroups, params],
    queryFn: () => diffGroupApi.getGroups(params),
    ...options,
  });
}

export function useDiffGroup(
  id: string,
  options?: Omit<UseQueryOptions<ApiResponse<DiffGroup>, Error>, 'queryKey' | 'queryFn'>
) {
  return useQuery({
    queryKey: queryKeys.diffGroup(id),
    queryFn: () => diffGroupApi.getGroup(id),
    enabled: !!id,
    ...options,
  });
}

export function useCreateGroup(options?: UseMutationOptions<ApiResponse<DiffGroup>, Error, { name: string; diffType: ReconciliationDiff['diffType']; diffIds: string[] }>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { name: string; diffType: ReconciliationDiff['diffType']; diffIds: string[] }) =>
      diffGroupApi.createGroup(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.diffGroups });
      queryClient.invalidateQueries({ queryKey: queryKeys.reconciliationDiffs });
    },
    ...options,
  });
}

export function useUpdateGroup(options?: UseMutationOptions<ApiResponse<DiffGroup>, Error, { id: string; updates: Partial<Pick<DiffGroup, 'name' | 'status' | 'diffIds'>> }>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, updates }: { id: string; updates: Partial<Pick<DiffGroup, 'name' | 'status' | 'diffIds'>> }) =>
      diffGroupApi.updateGroup(id, updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.diffGroups });
      queryClient.invalidateQueries({ queryKey: queryKeys.reconciliationDiffs });
    },
    ...options,
  });
}

export function useDeleteGroup(options?: UseMutationOptions<ApiResponse<null>, Error, string>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => diffGroupApi.deleteGroup(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.diffGroups });
    },
    ...options,
  });
}

export function useAttachments(
  params?: {
    diffId?: string;
    transactionId?: string;
  },
  options?: Omit<UseQueryOptions<ApiResponse<Attachment[]>, Error>, 'queryKey' | 'queryFn'>
) {
  return useQuery({
    queryKey: [...queryKeys.attachments, params],
    queryFn: () => attachmentApi.getAttachments(params),
    ...options,
  });
}

export function useUploadAttachment(options?: UseMutationOptions<ApiResponse<Attachment>, Error, { file: File; diffId?: string; transactionId?: string }>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { file: File; diffId?: string; transactionId?: string }) =>
      attachmentApi.uploadAttachment(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.attachments });
    },
    ...options,
  });
}

export function useDeleteAttachment(options?: UseMutationOptions<ApiResponse<null>, Error, string>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => attachmentApi.deleteAttachment(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.attachments });
    },
    ...options,
  });
}

export function useProcessingRules(
  params?: { isActive?: boolean },
  options?: Omit<UseQueryOptions<ApiResponse<ProcessingRule[]>, Error>, 'queryKey' | 'queryFn'>
) {
  return useQuery({
    queryKey: [...queryKeys.processingRules, params],
    queryFn: () => processingRuleApi.getRules(params),
    ...options,
  });
}

export function useProcessingRule(
  id: string,
  options?: Omit<UseQueryOptions<ApiResponse<ProcessingRule>, Error>, 'queryKey' | 'queryFn'>
) {
  return useQuery({
    queryKey: queryKeys.processingRule(id),
    queryFn: () => processingRuleApi.getRule(id),
    enabled: !!id,
    ...options,
  });
}

export function useCreateRule(options?: UseMutationOptions<ApiResponse<ProcessingRule>, Error, Omit<ProcessingRule, 'id' | 'createdAt'>>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Omit<ProcessingRule, 'id' | 'createdAt'>) =>
      processingRuleApi.createRule(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.processingRules });
    },
    ...options,
  });
}

export function useUpdateRule(options?: UseMutationOptions<ApiResponse<ProcessingRule>, Error, { id: string; updates: Partial<Omit<ProcessingRule, 'id' | 'createdAt'>> }>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, updates }: { id: string; updates: Partial<Omit<ProcessingRule, 'id' | 'createdAt'>> }) =>
      processingRuleApi.updateRule(id, updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.processingRules });
    },
    ...options,
  });
}

export function useDeleteRule(options?: UseMutationOptions<ApiResponse<null>, Error, string>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => processingRuleApi.deleteRule(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.processingRules });
    },
    ...options,
  });
}

export function useExecuteRule(options?: UseMutationOptions<ApiResponse<{ processed: number; errors: string[] }>, Error, string>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => processingRuleApi.executeRule(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.reconciliationDiffs });
      queryClient.invalidateQueries({ queryKey: queryKeys.diffGroups });
    },
    ...options,
  });
}

export function useExecuteRules(options?: UseMutationOptions<ApiResponse<{ processed: number; errors: string[] }>, Error, string[]>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ruleIds: string[]) => processingRuleApi.executeRules(ruleIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.reconciliationDiffs });
      queryClient.invalidateQueries({ queryKey: queryKeys.diffGroups });
    },
    ...options,
  });
}
