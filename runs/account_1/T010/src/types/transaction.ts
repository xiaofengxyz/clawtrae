import { Id, Timestamp } from './common';

export type TransactionType = 'income' | 'expense' | 'transfer';
export type TransactionSource = 'bank' | 'system' | 'manual';
export type TransactionStatus = 'matched' | 'unmatched' | 'pending' | 'ignored';

export interface Transaction extends Timestamp {
  id: Id;
  transactionNo: string;
  amount: number;
  currency: string;
  type: TransactionType;
  source: TransactionSource;
  status: TransactionStatus;
  transactionDate: string;
  description: string;
  counterparty?: string;
  referenceNo?: string;
  matchedTransactionId?: Id;
  metadata?: Record<string, unknown>;
}

export interface TransactionFilterParams {
  type?: TransactionType;
  source?: TransactionSource;
  status?: TransactionStatus;
  startDate?: string;
  endDate?: string;
  minAmount?: number;
  maxAmount?: number;
  search?: string;
}

export interface CreateTransactionInput {
  transactionNo: string;
  amount: number;
  currency: string;
  type: TransactionType;
  source: TransactionSource;
  transactionDate: string;
  description: string;
  counterparty?: string;
  referenceNo?: string;
  metadata?: Record<string, unknown>;
}

export interface UpdateTransactionInput {
  id: Id;
  status?: TransactionStatus;
  description?: string;
  counterparty?: string;
  referenceNo?: string;
  metadata?: Record<string, unknown>;
}
