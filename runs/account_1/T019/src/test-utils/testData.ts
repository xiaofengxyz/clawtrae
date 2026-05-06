import {
  DifferenceItem,
  ProcessingRule,
  BatchOperationResult,
  ProcessingStatus,
  DifferenceType,
  AccountType,
  Attachment,
  ToastMessage,
} from '../types';

export const createMockDifferenceItem = (
  overrides: Partial<DifferenceItem> = {}
): DifferenceItem => {
  const base: DifferenceItem = {
    id: `diff-${Math.random().toString(36).substr(2, 9)}`,
    transactionId: `txn-${Math.floor(Math.random() * 10000)}`,
    description: '测试交易记录',
    amount: Math.random() > 0.5 ? 1000 : -500,
    differenceType: 'amount_mismatch' as DifferenceType,
    accountType: 'bank' as AccountType,
    transactionDate: '2024-01-15',
    status: 'pending' as ProcessingStatus,
    attachments: [],
    createdAt: '2024-01-15T10:00:00.000Z',
    updatedAt: '2024-01-15T10:00:00.000Z',
  };
  return { ...base, ...overrides };
};

export const createMockAttachment = (
  overrides: Partial<Attachment> = {}
): Attachment => {
  const base: Attachment = {
    id: `att-${Math.random().toString(36).substr(2, 9)}`,
    name: 'test-invoice.pdf',
    type: 'invoice',
    url: '/mock-attachments/test.pdf',
    size: 102400,
    createdAt: '2024-01-15T10:00:00.000Z',
  };
  return { ...base, ...overrides };
};

export const createMockProcessingRule = (
  overrides: Partial<ProcessingRule> = {}
): ProcessingRule => {
  const base: ProcessingRule = {
    id: `rule-${Math.random().toString(36).substr(2, 9)}`,
    name: '测试规则',
    description: '测试规则描述',
    conditions: [
      {
        field: 'amount',
        operator: 'less_than',
        value: 100,
      },
    ],
    action: {
      type: 'mark_ignored',
      targetStatus: 'ignored',
    },
    isActive: true,
  };
  return { ...base, ...overrides };
};

export const createMockBatchSuccessResult = (
  processed: number = 5
): BatchOperationResult => ({
  success: true,
  processed,
  failed: 0,
  errors: [],
});

export const createMockBatchPartialResult = (
  processed: number = 3,
  failed: number = 2,
  failedIds: string[] = ['diff-1', 'diff-2']
): BatchOperationResult => ({
  success: false,
  processed,
  failed,
  errors: failedIds.map((id, index) => ({
    itemId: id,
    error: `处理失败: 错误 ${index + 1}`,
  })),
});

export const createMockBatchFailureResult = (
  total: number = 5,
  ids: string[] = ['diff-1', 'diff-2', 'diff-3', 'diff-4', 'diff-5']
): BatchOperationResult => ({
  success: false,
  processed: 0,
  failed: total,
  errors: ids.map((id, index) => ({
    itemId: id,
    error: `处理失败: 服务器错误 ${index + 1}`,
  })),
});

export const createMockToast = (
  overrides: Partial<ToastMessage> = {}
): ToastMessage => {
  const base: ToastMessage = {
    id: `toast-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    type: 'success',
    message: '操作成功',
    duration: 3000,
  };
  return { ...base, ...overrides };
};

export const createMultipleDifferences = (count: number): DifferenceItem[] => {
  return Array.from({ length: count }, (_, i) =>
    createMockDifferenceItem({
      id: `diff-${i + 1}`,
      transactionId: `txn-${1001 + i}`,
      description: `交易记录 ${i + 1}`,
      status: 'pending' as ProcessingStatus,
    })
  );
};

export const createMockDifferencesForTesting = (): DifferenceItem[] => {
  return [
    createMockDifferenceItem({ id: 'diff-1', status: 'pending', amount: 100 }),
    createMockDifferenceItem({ id: 'diff-2', status: 'pending', amount: -50 }),
    createMockDifferenceItem({ id: 'diff-3', status: 'resolved', amount: 200 }),
    createMockDifferenceItem({ id: 'diff-4', status: 'ignored', amount: -30 }),
    createMockDifferenceItem({ id: 'diff-5', status: 'processing', amount: 500 }),
  ];
};

export const createMockRulesForTesting = (): ProcessingRule[] => {
  return [
    createMockProcessingRule({
      id: 'rule-1',
      name: '自动标记小额差异',
      action: { type: 'mark_ignored', targetStatus: 'ignored' },
      isActive: true,
    }),
    createMockProcessingRule({
      id: 'rule-2',
      name: '标记重复记录',
      action: { type: 'mark_resolved', targetStatus: 'resolved' },
      isActive: true,
    }),
    createMockProcessingRule({
      id: 'rule-3',
      name: '待处理标记',
      action: { type: 'assign', targetStatus: 'processing', assigneeId: 'user-1' },
      isActive: false,
    }),
  ];
};

export const mockFetchResponse = <T>(data: T, ok: boolean = true, status: number = 200) => {
  return Promise.resolve({
    ok,
    status,
    json: () => Promise.resolve(data),
    text: () => Promise.resolve(JSON.stringify(data)),
  } as Response);
};

export const mockFetchError = (status: number = 500, message: string = 'Internal Server Error') => {
  return Promise.resolve({
    ok: false,
    status,
    json: () => Promise.reject(new Error(message)),
    text: () => Promise.resolve(message),
    statusText: message,
  } as Response);
};
