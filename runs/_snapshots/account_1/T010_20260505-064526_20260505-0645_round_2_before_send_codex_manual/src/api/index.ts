import {
  Transaction,
  ReconciliationDifference,
  DifferenceGroup,
  ProcessingRule,
  VoucherAttachment,
  PaginatedResponse,
  QueryParams,
  BatchOperationResult,
  Id,
  TransactionFilterParams,
  DifferenceFilterParams,
  AttachmentFilterParams,
  CreateTransactionInput,
  UpdateTransactionInput,
  BatchMarkResolvedInput,
  BatchMarkByRuleInput,
} from '../types';

export interface TransactionApi {
  getTransactions: (params?: TransactionFilterParams & QueryParams) => Promise<PaginatedResponse<Transaction>>;
  getTransaction: (id: Id) => Promise<Transaction>;
  createTransaction: (input: CreateTransactionInput) => Promise<Transaction>;
  updateTransaction: (input: UpdateTransactionInput) => Promise<Transaction>;
  deleteTransaction: (id: Id) => Promise<void>;
}

export interface ReconciliationApi {
  getDifferences: (params?: DifferenceFilterParams & QueryParams) => Promise<PaginatedResponse<ReconciliationDifference>>;
  getDifference: (id: Id) => Promise<ReconciliationDifference>;
  updateDifference: (id: Id, data: Partial<ReconciliationDifference>) => Promise<ReconciliationDifference>;
  batchMarkResolved: (input: BatchMarkResolvedInput) => Promise<BatchOperationResult>;
  batchMarkByRule: (input: BatchMarkByRuleInput) => Promise<BatchOperationResult>;
  
  getGroups: () => Promise<DifferenceGroup[]>;
  getGroup: (id: Id) => Promise<DifferenceGroup>;
  createGroup: (group: Omit<DifferenceGroup, 'id' | 'createdAt' | 'updatedAt'>) => Promise<DifferenceGroup>;
  updateGroup: (id: Id, data: Partial<DifferenceGroup>) => Promise<DifferenceGroup>;
  deleteGroup: (id: Id) => Promise<void>;
  addDifferencesToGroup: (groupId: Id, differenceIds: Id[]) => Promise<DifferenceGroup>;
  removeDifferencesFromGroup: (groupId: Id, differenceIds: Id[]) => Promise<DifferenceGroup>;
  
  getRules: () => Promise<ProcessingRule[]>;
  getRule: (id: Id) => Promise<ProcessingRule>;
  createRule: (rule: Omit<ProcessingRule, 'id' | 'createdAt' | 'updatedAt'>) => Promise<ProcessingRule>;
  updateRule: (id: Id, data: Partial<ProcessingRule>) => Promise<ProcessingRule>;
  deleteRule: (id: Id) => Promise<void>;
  runRule: (id: Id, dryRun?: boolean) => Promise<BatchOperationResult>;
}

export interface AttachmentApi {
  getAttachments: (params?: AttachmentFilterParams & QueryParams) => Promise<PaginatedResponse<VoucherAttachment>>;
  getAttachment: (id: Id) => Promise<VoucherAttachment>;
  uploadAttachment: (file: File, type: string, relatedEntityType: string, relatedEntityId: Id) => Promise<VoucherAttachment>;
  deleteAttachment: (id: Id) => Promise<void>;
  getPreviewUrl: (id: Id) => Promise<string>;
}

export * from './mock';
