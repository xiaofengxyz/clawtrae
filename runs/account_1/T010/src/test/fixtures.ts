import {
  ReconciliationDifference,
  ProcessingRule,
  BatchOperationResult,
  Id,
  DifferenceType,
  DifferenceSeverity,
  DifferenceStatus,
  ResolutionType,
} from '../types';

const now = () => new Date().toISOString();

export const createMockDifference = (
  overrides: Partial<ReconciliationDifference> = {}
): ReconciliationDifference => ({
  id: `diff_${Math.random().toString(36).substr(2, 9)}`,
  differenceNo: `DIFF-${Date.now()}`,
  type: 'amount_mismatch' as DifferenceType,
  severity: 'high' as DifferenceSeverity,
  status: 'open' as DifferenceStatus,
  description: 'Test difference',
  amount: 100.00,
  currency: 'CNY',
  createdAt: now(),
  updatedAt: now(),
  ...overrides,
});

export const createMockDifferences = (count: number): ReconciliationDifference[] => {
  return Array.from({ length: count }, (_, index) =>
    createMockDifference({
      id: `diff_${index + 1}`,
      differenceNo: `DIFF-2024-${String(index + 1).padStart(3, '0')}`,
      amount: (index + 1) * 100,
    })
  );
};

export const createMockRule = (
  overrides: Partial<ProcessingRule> = {}
): ProcessingRule => ({
  id: `rule_${Math.random().toString(36).substr(2, 9)}`,
  name: 'Test Rule',
  description: 'Test processing rule',
  isActive: true,
  criteria: {
    maxAmount: 1000,
    status: ['open' as DifferenceStatus],
  },
  action: {
    type: 'mark_ignored',
    note: 'Auto-ignored by rule',
  },
  priority: 1,
  createdAt: now(),
  updatedAt: now(),
  ...overrides,
});

export const createBatchSuccessResult = (
  processed: number
): BatchOperationResult => ({
  success: true,
  processed,
  failed: 0,
  errors: [],
});

export const createBatchPartialFailureResult = (
  processed: number,
  failed: number
): BatchOperationResult => ({
  success: false,
  processed,
  failed,
  errors: Array.from({ length: failed }, (_, i) => ({
    id: `failed_${i + 1}`,
    error: 'Processing failed',
  })),
});

export const createBatchTotalFailureResult = (
  failed: number
): BatchOperationResult => ({
  success: false,
  processed: 0,
  failed,
  errors: Array.from({ length: failed }, (_, i) => ({
    id: `failed_${i + 1}`,
    error: 'Processing failed',
  })),
});

export const createMockPaginatedResponse = <T>(
  data: T[],
  page: number = 1,
  pageSize: number = 10
) => ({
  data,
  total: data.length,
  page,
  pageSize,
  hasMore: data.length > page * pageSize,
});
