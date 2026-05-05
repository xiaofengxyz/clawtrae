import { useQuery, useMutation, UseQueryResult, UseMutationResult } from '@tanstack/react-query';
import {
  DifferenceGroup,
  ProcessingRule,
  BatchOperationResult,
  Id,
} from '../types';
import { reconciliationApi } from '../api';
import { queryKeys, invalidateGroupQueries, invalidateRuleQueries, invalidateDifferenceQueries } from './queryClient';

export const useGroups = (): UseQueryResult<DifferenceGroup[]> => {
  return useQuery({
    queryKey: queryKeys.groups.lists(),
    queryFn: () => reconciliationApi.getGroups(),
  });
};

export const useGroup = (id: Id): UseQueryResult<DifferenceGroup> => {
  return useQuery({
    queryKey: queryKeys.groups.detail(id),
    queryFn: () => reconciliationApi.getGroup(id),
    enabled: !!id,
  });
};

export const useCreateGroup = (): UseMutationResult<
  DifferenceGroup,
  Error,
  Omit<DifferenceGroup, 'id' | 'createdAt' | 'updatedAt'>
> => {
  return useMutation({
    mutationFn: (group) => reconciliationApi.createGroup(group),
    onSuccess: () => {
      invalidateGroupQueries();
    },
  });
};

export const useUpdateGroup = (): UseMutationResult<
  DifferenceGroup,
  Error,
  { id: Id; data: Partial<DifferenceGroup> }
> => {
  return useMutation({
    mutationFn: ({ id, data }) => reconciliationApi.updateGroup(id, data),
    onSuccess: () => {
      invalidateGroupQueries();
    },
  });
};

export const useDeleteGroup = (): UseMutationResult<void, Error, Id> => {
  return useMutation({
    mutationFn: (id) => reconciliationApi.deleteGroup(id),
    onSuccess: () => {
      invalidateGroupQueries();
    },
  });
};

export const useAddDifferencesToGroup = (): UseMutationResult<
  DifferenceGroup,
  Error,
  { groupId: Id; differenceIds: Id[] }
> => {
  return useMutation({
    mutationFn: ({ groupId, differenceIds }) => reconciliationApi.addDifferencesToGroup(groupId, differenceIds),
    onSuccess: () => {
      invalidateGroupQueries();
      invalidateDifferenceQueries();
    },
  });
};

export const useRemoveDifferencesFromGroup = (): UseMutationResult<
  DifferenceGroup,
  Error,
  { groupId: Id; differenceIds: Id[] }
> => {
  return useMutation({
    mutationFn: ({ groupId, differenceIds }) => reconciliationApi.removeDifferencesFromGroup(groupId, differenceIds),
    onSuccess: () => {
      invalidateGroupQueries();
      invalidateDifferenceQueries();
    },
  });
};

export const useRules = (): UseQueryResult<ProcessingRule[]> => {
  return useQuery({
    queryKey: queryKeys.rules.lists(),
    queryFn: () => reconciliationApi.getRules(),
  });
};

export const useRule = (id: Id): UseQueryResult<ProcessingRule> => {
  return useQuery({
    queryKey: queryKeys.rules.detail(id),
    queryFn: () => reconciliationApi.getRule(id),
    enabled: !!id,
  });
};

export const useCreateRule = (): UseMutationResult<
  ProcessingRule,
  Error,
  Omit<ProcessingRule, 'id' | 'createdAt' | 'updatedAt'>
> => {
  return useMutation({
    mutationFn: (rule) => reconciliationApi.createRule(rule),
    onSuccess: () => {
      invalidateRuleQueries();
    },
  });
};

export const useUpdateRule = (): UseMutationResult<
  ProcessingRule,
  Error,
  { id: Id; data: Partial<ProcessingRule> }
> => {
  return useMutation({
    mutationFn: ({ id, data }) => reconciliationApi.updateRule(id, data),
    onSuccess: () => {
      invalidateRuleQueries();
    },
  });
};

export const useDeleteRule = (): UseMutationResult<void, Error, Id> => {
  return useMutation({
    mutationFn: (id) => reconciliationApi.deleteRule(id),
    onSuccess: () => {
      invalidateRuleQueries();
    },
  });
};

export const useRunRule = (): UseMutationResult<
  BatchOperationResult,
  Error,
  { id: Id; dryRun?: boolean }
> => {
  return useMutation({
    mutationFn: ({ id, dryRun }) => reconciliationApi.runRule(id, dryRun),
    onSuccess: (_, variables) => {
      if (!variables.dryRun) {
        invalidateDifferenceQueries();
        invalidateRuleQueries();
      }
    },
  });
};
