export interface DifferenceItem {
  id: string;
  transactionId: string;
  description: string;
  amount: number;
  differenceType: DifferenceType;
  accountType: AccountType;
  transactionDate: string;
  status: ProcessingStatus;
  attachments: Attachment[];
  createdAt: string;
  updatedAt: string;
}

export type DifferenceType = 'amount_mismatch' | 'missing_record' | 'duplicate_record' | 'date_mismatch' | 'unknown';

export type AccountType = 'bank' | 'ledger';

export type ProcessingStatus = 'pending' | 'processing' | 'resolved' | 'ignored';

export interface Attachment {
  id: string;
  name: string;
  type: AttachmentType;
  url: string;
  size: number;
  createdAt: string;
}

export type AttachmentType = 'invoice' | 'receipt' | 'contract' | 'other';

export interface DifferenceGroup {
  groupKey: string;
  groupName: string;
  groupType: GroupType;
  items: DifferenceItem[];
  count: number;
  totalAmount: number;
}

export type GroupType = 'differenceType' | 'accountType' | 'status' | 'date';

export interface ProcessingRule {
  id: string;
  name: string;
  description: string;
  conditions: RuleCondition[];
  action: RuleAction;
  isActive: boolean;
}

export interface RuleCondition {
  field: string;
  operator: 'equals' | 'not_equals' | 'contains' | 'greater_than' | 'less_than';
  value: string | number;
}

export interface RuleAction {
  type: 'mark_resolved' | 'mark_ignored' | 'assign';
  targetStatus?: ProcessingStatus;
  assigneeId?: string;
}

export interface BatchOperationResult {
  success: boolean;
  processed: number;
  failed: number;
  errors: BatchError[];
}

export interface BatchError {
  itemId: string;
  error: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  message: string;
  duration?: number;
}
