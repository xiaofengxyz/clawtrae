import { useQuery, useMutation, UseQueryResult, UseMutationResult } from '@tanstack/react-query';
import {
  Transaction,
  PaginatedResponse,
  TransactionFilterParams,
  CreateTransactionInput,
  UpdateTransactionInput,
  Id,
} from '../types';
import { transactionApi } from '../api';
import { queryKeys, invalidateTransactionQueries } from './queryClient';

export const useTransactions = (
  params?: TransactionFilterParams & { page?: number; pageSize?: number }
): UseQueryResult<PaginatedResponse<Transaction>> => {
  return useQuery({
    queryKey: queryKeys.transactions.list(params),
    queryFn: () => transactionApi.getTransactions(params),
  });
};

export const useTransaction = (id: Id): UseQueryResult<Transaction> => {
  return useQuery({
    queryKey: queryKeys.transactions.detail(id),
    queryFn: () => transactionApi.getTransaction(id),
    enabled: !!id,
  });
};

export const useCreateTransaction = (): UseMutationResult<Transaction, Error, Partial<Transaction>> => {
  return useMutation({
    mutationFn: (input) => transactionApi.createTransaction(input),
    onSuccess: () => {
      invalidateTransactionQueries();
    },
  });
};

export const useUpdateTransaction = (): UseMutationResult<
  Transaction,
  Error,
  { id: Id; data: Partial<Transaction> }
> => {
  return useMutation({
    mutationFn: ({ id, data }) => transactionApi.updateTransaction(id, data),
    onSuccess: (_, { id }) => {
      invalidateTransactionQueries();
    },
  });
};

export const useDeleteTransaction = (): UseMutationResult<void, Error, Id> => {
  return useMutation({
    mutationFn: (id) => transactionApi.deleteTransaction(id),
    onSuccess: () => {
      invalidateTransactionQueries();
    },
  });
};
