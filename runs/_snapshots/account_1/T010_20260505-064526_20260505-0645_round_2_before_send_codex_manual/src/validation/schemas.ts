import { z } from 'zod';
import {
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

export const TransactionTypeSchema = z.enum(['income', 'expense', 'transfer'] as TransactionType[]);
export const TransactionSourceSchema = z.enum(['bank', 'system', 'manual'] as TransactionSource[]);
export const TransactionStatusSchema = z.enum(['matched', 'unmatched', 'pending', 'ignored'] as TransactionStatus[]);

export const DifferenceTypeSchema = z.enum([
  'amount_mismatch',
  'date_mismatch',
  'missing_bank',
  'missing_system',
  'duplicate',
  'other',
] as DifferenceType[]);

export const DifferenceSeveritySchema = z.enum(['critical', 'high', 'medium', 'low'] as DifferenceSeverity[]);
export const DifferenceStatusSchema = z.enum(['open', 'investigating', 'resolved', 'ignored'] as DifferenceStatus[]);
export const ResolutionTypeSchema = z.enum(['adjustment', 'write_off', 'ignore', 'match'] as ResolutionType[]);

export const AttachmentTypeSchema = z.enum(['invoice', 'receipt', 'contract', 'statement', 'other'] as AttachmentType[]);
export const AttachmentStatusSchema = z.enum(['uploading', 'ready', 'error', 'deleted'] as AttachmentStatus[]);

export const IdSchema = z.string().min(1).refine((val) => {
  return /^[a-zA-Z0-9_\-]+$/.test(val);
}, 'Invalid ID format');

export const TimestampSchema = z.object({
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const TransactionSchema = z.object({
  id: IdSchema,
  transactionNo: z.string().min(1),
  amount: z.number(),
  currency: z.string().min(1).max(10),
  type: TransactionTypeSchema,
  source: TransactionSourceSchema,
  status: TransactionStatusSchema,
  transactionDate: z.string().date(),
  description: z.string().max(500),
  counterparty: z.string().max(200).optional(),
  referenceNo: z.string().max(100).optional(),
  matchedTransactionId: IdSchema.optional(),
  metadata: z.record(z.unknown()).optional(),
}).merge(TimestampSchema);

export const ReconciliationDifferenceSchema = z.object({
  id: IdSchema,
  differenceNo: z.string().min(1),
  type: DifferenceTypeSchema,
  severity: DifferenceSeveritySchema,
  status: DifferenceStatusSchema,
  description: z.string().max(1000),
  amount: z.number(),
  currency: z.string().min(1).max(10),
  bankTransactionId: IdSchema.optional(),
  systemTransactionId: IdSchema.optional(),
  groupId: IdSchema.optional(),
  assignedTo: z.string().max(100).optional(),
  resolution: z.object({
    type: ResolutionTypeSchema,
    note: z.string().max(1000).optional(),
    resolvedBy: z.string().max(100).optional(),
    resolvedAt: z.string().datetime().optional(),
  }).optional(),
  metadata: z.record(z.unknown()).optional(),
}).merge(TimestampSchema);

export const DifferenceGroupSchema = z.object({
  id: IdSchema,
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  criteria: z.object({
    type: DifferenceTypeSchema.array().optional(),
    severity: DifferenceSeveritySchema.array().optional(),
    minAmount: z.number().min(0).optional(),
    maxAmount: z.number().min(0).optional(),
    status: DifferenceStatusSchema.array().optional(),
  }),
  isAutoGroup: z.boolean(),
  differenceIds: IdSchema.array(),
  totalAmount: z.number().min(0),
  differenceCount: z.number().int().min(0),
}).merge(TimestampSchema);

export const ProcessingRuleSchema = z.object({
  id: IdSchema,
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  isActive: z.boolean(),
  criteria: z.object({
    type: DifferenceTypeSchema.array().optional(),
    severity: DifferenceSeveritySchema.array().optional(),
    minAmount: z.number().min(0).optional(),
    maxAmount: z.number().min(0).optional(),
    status: DifferenceStatusSchema.array().optional(),
    descriptionContains: z.string().array().optional(),
  }),
  action: z.object({
    type: z.enum(['mark_resolved', 'mark_ignored', 'assign']),
    resolutionType: ResolutionTypeSchema.optional(),
    note: z.string().max(1000).optional(),
    assignee: z.string().max(100).optional(),
  }),
  priority: z.number().int().min(1),
  lastRunAt: z.string().datetime().optional(),
}).merge(TimestampSchema);

export const VoucherAttachmentSchema = z.object({
  id: IdSchema,
  name: z.string().min(1),
  originalName: z.string().min(1),
  type: AttachmentTypeSchema,
  mimeType: z.string().min(1),
  size: z.number().int().min(0),
  status: AttachmentStatusSchema,
  url: z.string().url(),
  thumbnailUrl: z.string().url().optional(),
  relatedEntityType: z.enum(['transaction', 'difference']),
  relatedEntityId: IdSchema,
  uploadedBy: z.string().min(1).max(100),
  metadata: z.record(z.unknown()).optional(),
}).merge(TimestampSchema);

export const PaginationParamsSchema = z.object({
  page: z.number().int().min(1).optional(),
  pageSize: z.number().int().min(1).max(1000).optional(),
});

export const SortParamsSchema = z.object({
  sortBy: z.string().min(1).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

export const BatchOperationResultSchema = z.object({
  success: z.boolean(),
  processed: z.number().int().min(0),
  failed: z.number().int().min(0),
  errors: z.array(
    z.object({
      id: IdSchema,
      error: z.string(),
    })
  ),
});

export const validateTransaction = (data: unknown) => TransactionSchema.safeParse(data);
export const validateDifference = (data: unknown) => ReconciliationDifferenceSchema.safeParse(data);
export const validateGroup = (data: unknown) => DifferenceGroupSchema.safeParse(data);
export const validateRule = (data: unknown) => ProcessingRuleSchema.safeParse(data);
export const validateAttachment = (data: unknown) => VoucherAttachmentSchema.safeParse(data);

export const parseTransaction = (data: unknown) => TransactionSchema.parse(data);
export const parseDifference = (data: unknown) => ReconciliationDifferenceSchema.parse(data);
export const parseGroup = (data: unknown) => DifferenceGroupSchema.parse(data);
export const parseRule = (data: unknown) => ProcessingRuleSchema.parse(data);
export const parseAttachment = (data: unknown) => VoucherAttachmentSchema.parse(data);
