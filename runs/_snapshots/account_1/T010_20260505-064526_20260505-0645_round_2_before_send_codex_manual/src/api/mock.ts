import {
  Transaction,
  ReconciliationDifference,
  DifferenceGroup,
  ProcessingRule,
  VoucherAttachment,
  PaginatedResponse,
  BatchOperationResult,
  Id,
  TransactionType,
  TransactionSource,
  TransactionStatus,
  DifferenceType,
  DifferenceSeverity,
  DifferenceStatus,
  ResolutionType,
  AttachmentType,
  AttachmentStatus,
} from '../types';

let idCounter = 1;
const generateId = (): Id => `id_${idCounter++}`;

const now = () => new Date().toISOString();

const mockTransactions: Transaction[] = [
  {
    id: generateId(),
    transactionNo: 'TXN-2024-001',
    amount: 1500.00,
    currency: 'CNY',
    type: 'income' as TransactionType,
    source: 'bank' as TransactionSource,
    status: 'matched' as TransactionStatus,
    transactionDate: '2024-01-15',
    description: '销售收入 - 客户A',
    counterparty: '客户A有限公司',
    referenceNo: 'INV-2024-001',
    createdAt: now(),
    updatedAt: now(),
  },
  {
    id: generateId(),
    transactionNo: 'TXN-2024-002',
    amount: -500.00,
    currency: 'CNY',
    type: 'expense' as TransactionType,
    source: 'bank' as TransactionSource,
    status: 'unmatched' as TransactionStatus,
    transactionDate: '2024-01-16',
    description: '办公费用',
    counterparty: '办公用品店',
    createdAt: now(),
    updatedAt: now(),
  },
  {
    id: generateId(),
    transactionNo: 'TXN-2024-003',
    amount: 3000.00,
    currency: 'CNY',
    type: 'income' as TransactionType,
    source: 'system' as TransactionSource,
    status: 'matched' as TransactionStatus,
    transactionDate: '2024-01-17',
    description: '服务费收入',
    counterparty: '客户B',
    createdAt: now(),
    updatedAt: now(),
  },
];

const mockDifferences: ReconciliationDifference[] = [
  {
    id: generateId(),
    differenceNo: 'DIFF-2024-001',
    type: 'amount_mismatch' as DifferenceType,
    severity: 'high' as DifferenceSeverity,
    status: 'open' as DifferenceStatus,
    description: '银行流水金额与系统记录不符',
    amount: 100.00,
    currency: 'CNY',
    bankTransactionId: 'txn_bank_001',
    systemTransactionId: 'txn_sys_001',
    createdAt: now(),
    updatedAt: now(),
  },
  {
    id: generateId(),
    differenceNo: 'DIFF-2024-002',
    type: 'date_mismatch' as DifferenceType,
    severity: 'medium' as DifferenceSeverity,
    status: 'investigating' as DifferenceStatus,
    description: '交易日期不一致',
    amount: 0,
    currency: 'CNY',
    bankTransactionId: 'txn_bank_002',
    systemTransactionId: 'txn_sys_002',
    assignedTo: '张三',
    createdAt: now(),
    updatedAt: now(),
  },
  {
    id: generateId(),
    differenceNo: 'DIFF-2024-003',
    type: 'missing_bank' as DifferenceType,
    severity: 'critical' as DifferenceSeverity,
    status: 'open' as DifferenceStatus,
    description: '银行流水缺失',
    amount: 5000.00,
    currency: 'CNY',
    systemTransactionId: 'txn_sys_003',
    createdAt: now(),
    updatedAt: now(),
  },
  {
    id: generateId(),
    differenceNo: 'DIFF-2024-004',
    type: 'other' as DifferenceType,
    severity: 'low' as DifferenceSeverity,
    status: 'resolved' as DifferenceStatus,
    description: '小额差异，已忽略',
    amount: 0.50,
    currency: 'CNY',
    resolution: {
      type: 'ignore' as ResolutionType,
      note: '小于1元的差异，自动忽略',
      resolvedBy: '系统',
      resolvedAt: now(),
    },
    createdAt: now(),
    updatedAt: now(),
  },
];

const mockGroups: DifferenceGroup[] = [
  {
    id: generateId(),
    name: '金额差异组',
    description: '所有金额不匹配的差异',
    criteria: {
      type: ['amount_mismatch' as DifferenceType],
      severity: ['high' as DifferenceSeverity, 'medium' as DifferenceSeverity],
    },
    isAutoGroup: true,
    differenceIds: [],
    totalAmount: 100.00,
    differenceCount: 1,
    createdAt: now(),
    updatedAt: now(),
  },
  {
    id: generateId(),
    name: '待处理差异',
    description: '需要人工处理的差异',
    criteria: {
      status: ['open' as DifferenceStatus],
    },
    isAutoGroup: true,
    differenceIds: [],
    totalAmount: 5100.00,
    differenceCount: 2,
    createdAt: now(),
    updatedAt: now(),
  },
];

const mockRules: ProcessingRule[] = [
  {
    id: generateId(),
    name: '自动忽略小额差异',
    description: '自动忽略金额小于1元的差异',
    isActive: true,
    criteria: {
      maxAmount: 1.00,
      status: ['open' as DifferenceStatus],
    },
    action: {
      type: 'mark_ignored',
      note: '小于1元的差异，自动忽略',
    },
    priority: 1,
    createdAt: now(),
    updatedAt: now(),
  },
  {
    id: generateId(),
    name: '自动匹配日期差异',
    description: '对于日期差异，自动标记为已解决',
    isActive: false,
    criteria: {
      type: ['date_mismatch' as DifferenceType],
      severity: ['low' as DifferenceSeverity],
    },
    action: {
      type: 'mark_resolved',
      resolutionType: 'match' as ResolutionType,
      note: '日期差异已自动匹配',
    },
    priority: 2,
    createdAt: now(),
    updatedAt: now(),
  },
];

const mockAttachments: VoucherAttachment[] = [
  {
    id: generateId(),
    name: 'invoice_001.pdf',
    originalName: '2024年1月发票.pdf',
    type: 'invoice' as AttachmentType,
    mimeType: 'application/pdf',
    size: 1024000,
    status: 'ready' as AttachmentStatus,
    url: '/attachments/invoice_001.pdf',
    thumbnailUrl: '/attachments/thumbnails/invoice_001.png',
    relatedEntityType: 'transaction',
    relatedEntityId: mockTransactions[0].id,
    uploadedBy: '张三',
    createdAt: now(),
    updatedAt: now(),
  },
  {
    id: generateId(),
    name: 'receipt_001.jpg',
    originalName: '收据001.jpg',
    type: 'receipt' as AttachmentType,
    mimeType: 'image/jpeg',
    size: 512000,
    status: 'ready' as AttachmentStatus,
    url: '/attachments/receipt_001.jpg',
    thumbnailUrl: '/attachments/thumbnails/receipt_001.jpg',
    relatedEntityType: 'difference',
    relatedEntityId: mockDifferences[0].id,
    uploadedBy: '李四',
    createdAt: now(),
    updatedAt: now(),
  },
];

const delay = <T>(value: T, ms: number = 300): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(value), ms));

export const transactionApi = {
  getTransactions: async (params?: { page?: number; pageSize?: number }): Promise<PaginatedResponse<Transaction>> => {
    const page = params?.page || 1;
    const pageSize = params?.pageSize || 10;
    const start = (page - 1) * pageSize;
    const end = start + pageSize;

    return delay({
      data: mockTransactions.slice(start, end),
      total: mockTransactions.length,
      page,
      pageSize,
      hasMore: end < mockTransactions.length,
    });
  },

  getTransaction: async (id: Id): Promise<Transaction> => {
    const transaction = mockTransactions.find((t) => t.id === id);
    if (!transaction) throw new Error('Transaction not found');
    return delay(transaction);
  },

  createTransaction: async (input: Partial<Transaction>): Promise<Transaction> => {
    const newTransaction: Transaction = {
      id: generateId(),
      transactionNo: input.transactionNo || `TXN-${Date.now()}`,
      amount: input.amount || 0,
      currency: input.currency || 'CNY',
      type: input.type || 'income',
      source: input.source || 'manual',
      status: input.status || 'pending',
      transactionDate: input.transactionDate || new Date().toISOString().split('T')[0],
      description: input.description || '',
      counterparty: input.counterparty,
      referenceNo: input.referenceNo,
      createdAt: now(),
      updatedAt: now(),
    };
    mockTransactions.unshift(newTransaction);
    return delay(newTransaction);
  },

  updateTransaction: async (id: Id, data: Partial<Transaction>): Promise<Transaction> => {
    const index = mockTransactions.findIndex((t) => t.id === id);
    if (index === -1) throw new Error('Transaction not found');
    mockTransactions[index] = { ...mockTransactions[index], ...data, updatedAt: now() };
    return delay(mockTransactions[index]);
  },

  deleteTransaction: async (id: Id): Promise<void> => {
    const index = mockTransactions.findIndex((t) => t.id === id);
    if (index === -1) throw new Error('Transaction not found');
    mockTransactions.splice(index, 1);
    return delay();
  },
};

export const reconciliationApi = {
  getDifferences: async (params?: { page?: number; pageSize?: number; status?: DifferenceStatus }): Promise<PaginatedResponse<ReconciliationDifference>> => {
    const page = params?.page || 1;
    const pageSize = params?.pageSize || 10;
    const status = params?.status;
    
    let filtered = mockDifferences;
    if (status) {
      filtered = mockDifferences.filter((d) => d.status === status);
    }

    const start = (page - 1) * pageSize;
    const end = start + pageSize;

    return delay({
      data: filtered.slice(start, end),
      total: filtered.length,
      page,
      pageSize,
      hasMore: end < filtered.length,
    });
  },

  getDifference: async (id: Id): Promise<ReconciliationDifference> => {
    const difference = mockDifferences.find((d) => d.id === id);
    if (!difference) throw new Error('Difference not found');
    return delay(difference);
  },

  updateDifference: async (id: Id, data: Partial<ReconciliationDifference>): Promise<ReconciliationDifference> => {
    const index = mockDifferences.findIndex((d) => d.id === id);
    if (index === -1) throw new Error('Difference not found');
    mockDifferences[index] = { ...mockDifferences[index], ...data, updatedAt: now() };
    return delay(mockDifferences[index]);
  },

  batchMarkResolved: async (input: { ids: Id[]; resolutionType: ResolutionType; note?: string }): Promise<BatchOperationResult> => {
    const errors: { id: Id; error: string }[] = [];
    let processed = 0;

    input.ids.forEach((id) => {
      const index = mockDifferences.findIndex((d) => d.id === id);
      if (index === -1) {
        errors.push({ id, error: 'Difference not found' });
        return;
      }
      mockDifferences[index] = {
        ...mockDifferences[index],
        status: 'resolved',
        resolution: {
          type: input.resolutionType,
          note: input.note,
          resolvedBy: '当前用户',
          resolvedAt: now(),
        },
        updatedAt: now(),
      };
      processed++;
    });

    return delay({
      success: errors.length === 0,
      processed,
      failed: errors.length,
      errors,
    });
  },

  batchMarkByRule: async (input: { ruleId: Id; dryRun?: boolean }): Promise<BatchOperationResult> => {
    const rule = mockRules.find((r) => r.id === input.ruleId);
    if (!rule) throw new Error('Rule not found');

    const matches = mockDifferences.filter((d) => {
      if (rule.criteria.maxAmount !== undefined && Math.abs(d.amount) > rule.criteria.maxAmount) return false;
      if (rule.criteria.status && !rule.criteria.status.includes(d.status)) return false;
      if (rule.criteria.type && !rule.criteria.type.includes(d.type)) return false;
      if (rule.criteria.severity && !rule.criteria.severity.includes(d.severity)) return false;
      return true;
    });

    if (input.dryRun) {
      return delay({
        success: true,
        processed: matches.length,
        failed: 0,
        errors: [],
      });
    }

    const ids = matches.map((m) => m.id);
    return this.batchMarkResolved({
      ids,
      resolutionType: rule.action.resolutionType || 'ignore',
      note: rule.action.note,
    });
  },

  getGroups: async (): Promise<DifferenceGroup[]> => delay(mockGroups),

  getGroup: async (id: Id): Promise<DifferenceGroup> => {
    const group = mockGroups.find((g) => g.id === id);
    if (!group) throw new Error('Group not found');
    return delay(group);
  },

  createGroup: async (group: Omit<DifferenceGroup, 'id' | 'createdAt' | 'updatedAt'>): Promise<DifferenceGroup> => {
    const newGroup: DifferenceGroup = {
      ...group,
      id: generateId(),
      createdAt: now(),
      updatedAt: now(),
    };
    mockGroups.push(newGroup);
    return delay(newGroup);
  },

  updateGroup: async (id: Id, data: Partial<DifferenceGroup>): Promise<DifferenceGroup> => {
    const index = mockGroups.findIndex((g) => g.id === id);
    if (index === -1) throw new Error('Group not found');
    mockGroups[index] = { ...mockGroups[index], ...data, updatedAt: now() };
    return delay(mockGroups[index]);
  },

  deleteGroup: async (id: Id): Promise<void> => {
    const index = mockGroups.findIndex((g) => g.id === id);
    if (index === -1) throw new Error('Group not found');
    mockGroups.splice(index, 1);
    return delay();
  },

  addDifferencesToGroup: async (groupId: Id, differenceIds: Id[]): Promise<DifferenceGroup> => {
    const group = mockGroups.find((g) => g.id === groupId);
    if (!group) throw new Error('Group not found');

    const newIds = [...new Set([...group.differenceIds, ...differenceIds])];
    const addedDifferences = mockDifferences.filter((d) => differenceIds.includes(d.id));

    group.differenceIds = newIds;
    group.differenceCount = newIds.length;
    group.totalAmount = mockDifferences
      .filter((d) => newIds.includes(d.id))
      .reduce((sum, d) => sum + Math.abs(d.amount), 0);
    group.updatedAt = now();

    return delay(group);
  },

  removeDifferencesFromGroup: async (groupId: Id, differenceIds: Id[]): Promise<DifferenceGroup> => {
    const group = mockGroups.find((g) => g.id === groupId);
    if (!group) throw new Error('Group not found');

    group.differenceIds = group.differenceIds.filter((id) => !differenceIds.includes(id));
    group.differenceCount = group.differenceIds.length;
    group.totalAmount = mockDifferences
      .filter((d) => group.differenceIds.includes(d.id))
      .reduce((sum, d) => sum + Math.abs(d.amount), 0);
    group.updatedAt = now();

    return delay(group);
  },

  getRules: async (): Promise<ProcessingRule[]> => delay(mockRules),

  getRule: async (id: Id): Promise<ProcessingRule> => {
    const rule = mockRules.find((r) => r.id === id);
    if (!rule) throw new Error('Rule not found');
    return delay(rule);
  },

  createRule: async (rule: Omit<ProcessingRule, 'id' | 'createdAt' | 'updatedAt'>): Promise<ProcessingRule> => {
    const newRule: ProcessingRule = {
      ...rule,
      id: generateId(),
      createdAt: now(),
      updatedAt: now(),
    };
    mockRules.push(newRule);
    return delay(newRule);
  },

  updateRule: async (id: Id, data: Partial<ProcessingRule>): Promise<ProcessingRule> => {
    const index = mockRules.findIndex((r) => r.id === id);
    if (index === -1) throw new Error('Rule not found');
    mockRules[index] = { ...mockRules[index], ...data, updatedAt: now() };
    return delay(mockRules[index]);
  },

  deleteRule: async (id: Id): Promise<void> => {
    const index = mockRules.findIndex((r) => r.id === id);
    if (index === -1) throw new Error('Rule not found');
    mockRules.splice(index, 1);
    return delay();
  },

  runRule: async (id: Id, dryRun?: boolean): Promise<BatchOperationResult> => {
    return this.batchMarkByRule({ ruleId: id, dryRun });
  },
};

export const attachmentApi = {
  getAttachments: async (params?: { relatedEntityType?: string; relatedEntityId?: Id; page?: number; pageSize?: number }): Promise<PaginatedResponse<VoucherAttachment>> => {
    const page = params?.page || 1;
    const pageSize = params?.pageSize || 10;
    
    let filtered = mockAttachments;
    if (params?.relatedEntityType && params?.relatedEntityId) {
      filtered = mockAttachments.filter(
        (a) => a.relatedEntityType === params.relatedEntityType && a.relatedEntityId === params.relatedEntityId
      );
    }

    const start = (page - 1) * pageSize;
    const end = start + pageSize;

    return delay({
      data: filtered.slice(start, end),
      total: filtered.length,
      page,
      pageSize,
      hasMore: end < filtered.length,
    });
  },

  getAttachment: async (id: Id): Promise<VoucherAttachment> => {
    const attachment = mockAttachments.find((a) => a.id === id);
    if (!attachment) throw new Error('Attachment not found');
    return delay(attachment);
  },

  uploadAttachment: async (
    file: File,
    type: AttachmentType,
    relatedEntityType: 'transaction' | 'difference',
    relatedEntityId: Id
  ): Promise<VoucherAttachment> => {
    const newAttachment: VoucherAttachment = {
      id: generateId(),
      name: file.name,
      originalName: file.name,
      type,
      mimeType: file.type,
      size: file.size,
      status: 'ready',
      url: `/attachments/${generateId()}`,
      relatedEntityType,
      relatedEntityId,
      uploadedBy: '当前用户',
      createdAt: now(),
      updatedAt: now(),
    };
    mockAttachments.unshift(newAttachment);
    return delay(newAttachment, 500);
  },

  deleteAttachment: async (id: Id): Promise<void> => {
    const index = mockAttachments.findIndex((a) => a.id === id);
    if (index === -1) throw new Error('Attachment not found');
    mockAttachments.splice(index, 1);
    return delay();
  },

  getPreviewUrl: async (id: Id): Promise<string> => {
    const attachment = mockAttachments.find((a) => a.id === id);
    if (!attachment) throw new Error('Attachment not found');
    return delay(attachment.url);
  },
};
