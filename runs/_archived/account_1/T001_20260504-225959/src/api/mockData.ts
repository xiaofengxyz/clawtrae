import type {
  Transaction,
  Difference,
  Attachment,
  ProcessingStatus,
  DifferenceType,
  PaginatedResponse,
} from './client';

const now = new Date();
const yesterday = new Date(now.getTime() - 86400000);
const twoDaysAgo = new Date(now.getTime() - 2 * 86400000);
const threeDaysAgo = new Date(now.getTime() - 3 * 86400000);
const weekAgo = new Date(now.getTime() - 7 * 86400000);

const dateToString = (date: Date): string => date.toISOString();

export const mockTransactions: Transaction[] = [
  {
    id: 'txn-001',
    date: dateToString(yesterday),
    amount: 1500.00,
    description: '销售收入 - 客户A',
    category: '收入',
    status: 'matched',
    attachments: ['att-001'],
  },
  {
    id: 'txn-002',
    date: dateToString(twoDaysAgo),
    amount: 3200.50,
    description: '办公用品采购',
    category: '支出',
    status: 'unmatched',
    attachments: ['att-002', 'att-003'],
  },
  {
    id: 'txn-003',
    date: dateToString(threeDaysAgo),
    amount: 500.00,
    description: '员工报销 - 差旅费',
    category: '支出',
    status: 'pending',
  },
];

export const mockDifferences: Difference[] = [
  {
    id: 'diff-001',
    transactionId: 'txn-002',
    type: 'amount',
    amount: 100.50,
    expectedAmount: 3301.00,
    actualAmount: 3200.50,
    description: '办公用品采购金额差异 - 发票金额与系统记录不符',
    status: 'pending',
    createdAt: dateToString(twoDaysAgo),
    updatedAt: dateToString(yesterday),
    attachments: ['att-002', 'att-003'],
    notes: '需要核对发票原件',
  },
  {
    id: 'diff-002',
    transactionId: 'txn-004',
    type: 'date',
    amount: 0,
    expectedAmount: 2500.00,
    actualAmount: 2500.00,
    description: '收入确认日期差异 - 系统记录日期与银行到账日期不一致',
    status: 'pending',
    createdAt: dateToString(threeDaysAgo),
    updatedAt: dateToString(threeDaysAgo),
  },
  {
    id: 'diff-003',
    transactionId: 'txn-005',
    type: 'amount',
    amount: 50.00,
    expectedAmount: 1000.00,
    actualAmount: 950.00,
    description: '小额差异 - 手续费扣除未记录',
    status: 'pending',
    createdAt: dateToString(weekAgo),
    updatedAt: dateToString(weekAgo),
  },
  {
    id: 'diff-004',
    transactionId: 'txn-006',
    type: 'status',
    amount: 0,
    expectedAmount: 800.00,
    actualAmount: 800.00,
    description: '状态差异 - 已付款但系统显示未付款',
    status: 'reviewed',
    createdAt: dateToString(threeDaysAgo),
    updatedAt: dateToString(yesterday),
    attachments: ['att-004'],
    notes: '已确认付款凭证，需要复核后标记已处理',
  },
  {
    id: 'diff-005',
    transactionId: 'txn-007',
    type: 'other',
    amount: 1200.00,
    expectedAmount: 3500.00,
    actualAmount: 2300.00,
    description: '复杂差异 - 多笔交易合并对账',
    status: 'reviewed',
    createdAt: dateToString(weekAgo),
    updatedAt: dateToString(twoDaysAgo),
  },
  {
    id: 'diff-006',
    transactionId: 'txn-008',
    type: 'amount',
    amount: 25.50,
    expectedAmount: 1525.50,
    actualAmount: 1500.00,
    description: '小额差异 - 四舍五入',
    status: 'processed',
    createdAt: dateToString(weekAgo),
    updatedAt: dateToString(threeDaysAgo),
    notes: '已确认四舍五入差异，标记已处理',
  },
  {
    id: 'diff-007',
    transactionId: 'txn-009',
    type: 'amount',
    amount: 10.00,
    expectedAmount: 100.00,
    actualAmount: 90.00,
    description: '测试差异 - 小额',
    status: 'processed',
    createdAt: dateToString(weekAgo),
    updatedAt: dateToString(twoDaysAgo),
  },
  {
    id: 'diff-008',
    transactionId: 'txn-010',
    type: 'amount',
    amount: 5.00,
    expectedAmount: 55.00,
    actualAmount: 50.00,
    description: '忽略的差异 - 金额太小无需处理',
    status: 'ignored',
    createdAt: dateToString(weekAgo),
    updatedAt: dateToString(weekAgo),
    notes: '金额小于10元，标记为忽略',
  },
];

export const mockAttachments: Attachment[] = [
  {
    id: 'att-001',
    name: '销售发票_20240101.pdf',
    type: 'application/pdf',
    size: 245678,
    url: 'https://example.com/attachments/att-001.pdf',
    uploadedAt: dateToString(yesterday),
  },
  {
    id: 'att-002',
    name: '办公用品采购发票.jpg',
    type: 'image/jpeg',
    size: 123456,
    url: 'https://example.com/attachments/att-002.jpg',
    uploadedAt: dateToString(twoDaysAgo),
  },
  {
    id: 'att-003',
    name: '采购订单_20240102.docx',
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    size: 34567,
    url: 'https://example.com/attachments/att-003.docx',
    uploadedAt: dateToString(twoDaysAgo),
  },
  {
    id: 'att-004',
    name: '银行转账凭证.pdf',
    type: 'application/pdf',
    size: 567890,
    url: 'https://example.com/attachments/att-004.pdf',
    uploadedAt: dateToString(threeDaysAgo),
  },
];

export function createPaginatedResponse<T>(
  data: T[],
  page: number = 1,
  pageSize: number = 20
): PaginatedResponse<T> {
  const start = (page - 1) * pageSize;
  const end = start + pageSize;
  const paginatedData = data.slice(start, end);

  return {
    data: paginatedData,
    total: data.length,
    page,
    pageSize,
  };
}

export function filterDifferences(
  differences: Difference[],
  filters?: {
    status?: ProcessingStatus;
    type?: DifferenceType;
    minAmount?: number;
    maxAmount?: number;
  }
): Difference[] {
  return differences.filter((diff) => {
    if (filters?.status && diff.status !== filters.status) return false;
    if (filters?.type && diff.type !== filters.type) return false;
    if (filters?.minAmount !== undefined && diff.amount < filters.minAmount) return false;
    if (filters?.maxAmount !== undefined && diff.amount > filters.maxAmount) return false;
    return true;
  });
}

export function groupDifferencesByStatus(
  differences: Difference[]
): Record<ProcessingStatus, Difference[]> {
  const groups: Record<ProcessingStatus, Difference[]> = {
    pending: [],
    processed: [],
    ignored: [],
    reviewed: [],
  };

  differences.forEach((diff) => {
    if (groups[diff.status]) {
      groups[diff.status].push(diff);
    }
  });

  return groups;
}
