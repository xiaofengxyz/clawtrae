export interface Transaction {
  id: string;
  date: string;
  amount: number;
  description: string;
  category: string;
  status: 'matched' | 'unmatched' | 'pending';
}

export interface ReconciliationDiff {
  id: string;
  transactionId: string;
  diffType: 'amount_mismatch' | 'missing_book' | 'missing_bank' | 'date_mismatch' | 'duplicate';
  bookAmount?: number;
  bankAmount?: number;
  difference?: number;
  bookDate?: string;
  bankDate?: string;
  description: string;
  status: 'pending' | 'reviewed' | 'resolved' | 'ignored';
  groupId?: string;
  attachments: Attachment[];
  createdAt: string;
  updatedAt: string;
  notes?: string;
}

export interface DiffGroup {
  id: string;
  name: string;
  diffType: ReconciliationDiff['diffType'];
  diffIds: string[];
  totalDiffs: number;
  totalAmount?: number;
  status: 'open' | 'reviewing' | 'closed';
  createdAt: string;
}

export interface Attachment {
  id: string;
  name: string;
  type: 'pdf' | 'image' | 'excel' | 'other';
  url: string;
  size: number;
  uploadedAt: string;
  uploadedBy: string;
  transactionId?: string;
  diffId?: string;
}

export interface ProcessingRule {
  id: string;
  name: string;
  description: string;
  criteria: {
    diffType?: ReconciliationDiff['diffType'][];
    minAmount?: number;
    maxAmount?: number;
    descriptionContains?: string;
    status?: ReconciliationDiff['status'][];
  };
  action: 'mark_resolved' | 'mark_ignored' | 'create_group';
  isActive: boolean;
  createdAt: string;
}

export interface ApiResponse<T> {
  data: T;
  success: boolean;
  message?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
