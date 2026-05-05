import { Decimal } from '@prisma/client/runtime/library';

export type UsageType = 'apiCall' | 'storage' | 'bandwidth' | 'compute';

export interface UsageLimits {
  apiCall: number | null;
  storage: number | null;
  bandwidth: number | null;
  compute: number | null;
}

export interface UsageMetrics {
  apiCall: number;
  storage: number;
  bandwidth: number;
  compute: number;
}

export interface UsagePercentage {
  apiCall: number | null;
  storage: number | null;
  bandwidth: number | null;
  compute: number | null;
}

export interface UsageThreshold {
  warning: number;
  critical: number;
  exceeded: number;
}

export const DEFAULT_THRESHOLDS: UsageThreshold = {
  warning: 70,
  critical: 90,
  exceeded: 100,
};

export interface BillingEstimate {
  basePrice: Decimal;
  usageCost: Decimal;
  overageCost: Decimal;
  tax: Decimal;
  total: Decimal;
  breakdown: {
    type: UsageType;
    usage: number;
    limit: number | null;
    cost: Decimal;
    overage: number;
    overageCost: Decimal;
  }[];
}

export interface OverageConfig {
  enabled: boolean;
  pricePerUnit: Partial<Record<UsageType, Decimal>>;
  hardCap: boolean;
}

export interface AlertContext {
  teamId: string;
  periodId?: string;
  subscriptionId?: string;
  alertType: string;
  level: 'INFO' | 'WARNING' | 'CRITICAL';
  title: string;
  message: string;
  threshold?: Decimal;
  currentValue?: Decimal;
  percentage?: Decimal;
  metadata?: Record<string, unknown>;
}

export interface SubscriptionStatusTransition {
  from: string;
  to: string;
  allowed: boolean;
  reason?: string;
}

export interface DateRange {
  start: Date;
  end: Date;
}

export interface PaginationParams {
  page?: number;
  pageSize?: number;
  cursor?: string;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page?: number;
  pageSize?: number;
  hasMore: boolean;
  cursor?: string;
}

export type TransactionCallback<T> = () => Promise<T>;

export interface ValidationRule<T> {
  field: keyof T;
  validator: (value: unknown) => boolean;
  message: string;
  required?: boolean;
}

export interface ValidationResult {
  valid: boolean;
  errors: {
    field: string;
    message: string;
  }[];
}
