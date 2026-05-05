import {
  Transaction,
  ReconciliationDifference,
  DifferenceGroup,
  ProcessingRule,
  VoucherAttachment,
  TransactionType,
  TransactionSource,
  TransactionStatus,
  DifferenceType,
  DifferenceSeverity,
  DifferenceStatus,
  ResolutionType,
  AttachmentType,
  AttachmentStatus,
  Id,
} from '../types';

const VALID_TRANSACTION_TYPES: ReadonlySet<TransactionType> = new Set(['income', 'expense', 'transfer']);
const VALID_TRANSACTION_SOURCES: ReadonlySet<TransactionSource> = new Set(['bank', 'system', 'manual']);
const VALID_TRANSACTION_STATUSES: ReadonlySet<TransactionStatus> = new Set(['matched', 'unmatched', 'pending', 'ignored']);

const VALID_DIFFERENCE_TYPES: ReadonlySet<DifferenceType> = new Set([
  'amount_mismatch',
  'date_mismatch',
  'missing_bank',
  'missing_system',
  'duplicate',
  'other',
]);

const VALID_DIFFERENCE_SEVERITIES: ReadonlySet<DifferenceSeverity> = new Set(['critical', 'high', 'medium', 'low']);
const VALID_DIFFERENCE_STATUSES: ReadonlySet<DifferenceStatus> = new Set(['open', 'investigating', 'resolved', 'ignored']);
const VALID_RESOLUTION_TYPES: ReadonlySet<ResolutionType> = new Set(['adjustment', 'write_off', 'ignore', 'match']);

const VALID_ATTACHMENT_TYPES: ReadonlySet<AttachmentType> = new Set(['invoice', 'receipt', 'contract', 'statement', 'other']);
const VALID_ATTACHMENT_STATUSES: ReadonlySet<AttachmentStatus> = new Set(['uploading', 'ready', 'error', 'deleted']);

export function isTransactionType(value: unknown): value is TransactionType {
  return typeof value === 'string' && VALID_TRANSACTION_TYPES.has(value as TransactionType);
}

export function isTransactionSource(value: unknown): value is TransactionSource {
  return typeof value === 'string' && VALID_TRANSACTION_SOURCES.has(value as TransactionSource);
}

export function isTransactionStatus(value: unknown): value is TransactionStatus {
  return typeof value === 'string' && VALID_TRANSACTION_STATUSES.has(value as TransactionStatus);
}

export function isDifferenceType(value: unknown): value is DifferenceType {
  return typeof value === 'string' && VALID_DIFFERENCE_TYPES.has(value as DifferenceType);
}

export function isDifferenceSeverity(value: unknown): value is DifferenceSeverity {
  return typeof value === 'string' && VALID_DIFFERENCE_SEVERITIES.has(value as DifferenceSeverity);
}

export function isDifferenceStatus(value: unknown): value is DifferenceStatus {
  return typeof value === 'string' && VALID_DIFFERENCE_STATUSES.has(value as DifferenceStatus);
}

export function isResolutionType(value: unknown): value is ResolutionType {
  return typeof value === 'string' && VALID_RESOLUTION_TYPES.has(value as ResolutionType);
}

export function isAttachmentType(value: unknown): value is AttachmentType {
  return typeof value === 'string' && VALID_ATTACHMENT_TYPES.has(value as AttachmentType);
}

export function isAttachmentStatus(value: unknown): value is AttachmentStatus {
  return typeof value === 'string' && VALID_ATTACHMENT_STATUSES.has(value as AttachmentStatus);
}

export function isId(value: unknown): value is Id {
  return typeof value === 'string' && value.length > 0 && /^[a-zA-Z0-9_\-]+$/.test(value);
}

export function isTransaction(value: unknown): value is Transaction {
  if (typeof value !== 'object' || value === null) return false;

  const obj = value as Record<string, unknown>;

  return (
    isId(obj.id) &&
    typeof obj.transactionNo === 'string' &&
    typeof obj.amount === 'number' &&
    typeof obj.currency === 'string' &&
    isTransactionType(obj.type) &&
    isTransactionSource(obj.source) &&
    isTransactionStatus(obj.status) &&
    typeof obj.transactionDate === 'string' &&
    typeof obj.description === 'string' &&
    typeof obj.createdAt === 'string' &&
    typeof obj.updatedAt === 'string'
  );
}

export function isReconciliationDifference(value: unknown): value is ReconciliationDifference {
  if (typeof value !== 'object' || value === null) return false;

  const obj = value as Record<string, unknown>;

  return (
    isId(obj.id) &&
    typeof obj.differenceNo === 'string' &&
    isDifferenceType(obj.type) &&
    isDifferenceSeverity(obj.severity) &&
    isDifferenceStatus(obj.status) &&
    typeof obj.description === 'string' &&
    typeof obj.amount === 'number' &&
    typeof obj.currency === 'string' &&
    typeof obj.createdAt === 'string' &&
    typeof obj.updatedAt === 'string'
  );
}

export function isDifferenceGroup(value: unknown): value is DifferenceGroup {
  if (typeof value !== 'object' || value === null) return false;

  const obj = value as Record<string, unknown>;

  return (
    isId(obj.id) &&
    typeof obj.name === 'string' &&
    typeof obj.criteria === 'object' &&
    obj.criteria !== null &&
    typeof obj.isAutoGroup === 'boolean' &&
    Array.isArray(obj.differenceIds) &&
    typeof obj.totalAmount === 'number' &&
    typeof obj.differenceCount === 'number' &&
    typeof obj.createdAt === 'string' &&
    typeof obj.updatedAt === 'string'
  );
}

export function isProcessingRule(value: unknown): value is ProcessingRule {
  if (typeof value !== 'object' || value === null) return false;

  const obj = value as Record<string, unknown>;

  return (
    isId(obj.id) &&
    typeof obj.name === 'string' &&
    typeof obj.isActive === 'boolean' &&
    typeof obj.criteria === 'object' &&
    obj.criteria !== null &&
    typeof obj.action === 'object' &&
    obj.action !== null &&
    typeof obj.priority === 'number' &&
    typeof obj.createdAt === 'string' &&
    typeof obj.updatedAt === 'string'
  );
}

export function isVoucherAttachment(value: unknown): value is VoucherAttachment {
  if (typeof value !== 'object' || value === null) return false;

  const obj = value as Record<string, unknown>;

  return (
    isId(obj.id) &&
    typeof obj.name === 'string' &&
    typeof obj.originalName === 'string' &&
    isAttachmentType(obj.type) &&
    typeof obj.mimeType === 'string' &&
    typeof obj.size === 'number' &&
    isAttachmentStatus(obj.status) &&
    typeof obj.url === 'string' &&
    typeof obj.relatedEntityType === 'string' &&
    isId(obj.relatedEntityId) &&
    typeof obj.uploadedBy === 'string' &&
    typeof obj.createdAt === 'string' &&
    typeof obj.updatedAt === 'string'
  );
}

export function assertTransaction(value: unknown): asserts value is Transaction {
  if (!isTransaction(value)) {
    throw new Error('Invalid Transaction object');
  }
}

export function assertReconciliationDifference(value: unknown): asserts value is ReconciliationDifference {
  if (!isReconciliationDifference(value)) {
    throw new Error('Invalid ReconciliationDifference object');
  }
}

export function assertDifferenceGroup(value: unknown): asserts value is DifferenceGroup {
  if (!isDifferenceGroup(value)) {
    throw new Error('Invalid DifferenceGroup object');
  }
}

export function assertProcessingRule(value: unknown): asserts value is ProcessingRule {
  if (!isProcessingRule(value)) {
    throw new Error('Invalid ProcessingRule object');
  }
}

export function assertVoucherAttachment(value: unknown): asserts value is VoucherAttachment {
  if (!isVoucherAttachment(value)) {
    throw new Error('Invalid VoucherAttachment object');
  }
}

export function assertId(value: unknown): asserts value is Id {
  if (!isId(value)) {
    throw new Error('Invalid ID');
  }
}
