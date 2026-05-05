import { Id, Timestamp } from './common';

export type DifferenceType = 'amount_mismatch' | 'date_mismatch' | 'missing_bank' | 'missing_system' | 'duplicate' | 'other';
export type DifferenceSeverity = 'critical' | 'high' | 'medium' | 'low';
export type DifferenceStatus = 'open' | 'investigating' | 'resolved' | 'ignored';
export type ResolutionType = 'adjustment' | 'write_off' | 'ignore' | 'match';

export interface ReconciliationDifference extends Timestamp {
  id: Id;
  differenceNo: string;
  type: DifferenceType;
  severity: DifferenceSeverity;
  status: DifferenceStatus;
  description: string;
  amount: number;
  currency: string;
  bankTransactionId?: Id;
  systemTransactionId?: Id;
  groupId?: Id;
  assignedTo?: string;
  resolution?: {
    type: ResolutionType;
    note?: string;
    resolvedBy?: string;
    resolvedAt?: string;
  };
  metadata?: Record<string, unknown>;
}

export interface DifferenceGroup extends Timestamp {
  id: Id;
  name: string;
  description?: string;
  criteria: {
    type?: DifferenceType[];
    severity?: DifferenceSeverity[];
    minAmount?: number;
    maxAmount?: number;
    status?: DifferenceStatus[];
  };
  isAutoGroup: boolean;
  differenceIds: Id[];
  totalAmount: number;
  differenceCount: number;
}

export interface ProcessingRule extends Timestamp {
  id: Id;
  name: string;
  description?: string;
  isActive: boolean;
  criteria: {
    type?: DifferenceType[];
    severity?: DifferenceSeverity[];
    minAmount?: number;
    maxAmount?: number;
    status?: DifferenceStatus[];
    descriptionContains?: string[];
  };
  action: {
    type: 'mark_resolved' | 'mark_ignored' | 'assign';
    resolutionType?: ResolutionType;
    note?: string;
    assignee?: string;
  };
  priority: number;
  lastRunAt?: string;
}

export interface DifferenceFilterParams {
  type?: DifferenceType;
  severity?: DifferenceSeverity;
  status?: DifferenceStatus;
  groupId?: Id;
  assignedTo?: string;
  startDate?: string;
  endDate?: string;
  minAmount?: number;
  maxAmount?: number;
  search?: string;
}

export interface BatchMarkResolvedInput {
  ids: Id[];
  resolutionType: ResolutionType;
  note?: string;
}

export interface BatchMarkByRuleInput {
  ruleId: Id;
  dryRun?: boolean;
}
