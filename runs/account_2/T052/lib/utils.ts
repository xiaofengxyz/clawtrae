import { Decimal } from '@prisma/client/runtime/library';
import {
  UsageType,
  UsageLimits,
  UsageMetrics,
  UsagePercentage,
  BillingEstimate,
  PaginatedResult,
  ValidationResult,
  ValidationRule,
  DateRange,
} from './types';
import { ValidationError } from './errors';

export function decimalToNumber(decimal: Decimal | null | undefined): number | null {
  if (decimal === null || decimal === undefined) return null;
  return decimal.toNumber();
}

export function numberToDecimal(num: number | null | undefined): Decimal | null {
  if (num === null || num === undefined) return null;
  return new Decimal(num);
}

export function formatCurrency(amount: Decimal | number, currency: string = 'USD'): string {
  const num = typeof amount === 'number' ? amount : decimalToNumber(amount) ?? 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
  }).format(num);
}

export function calculateUsagePercentage(
  usage: number,
  limit: number | null | undefined
): number | null {
  if (limit === null || limit === undefined || limit <= 0) return null;
  return (usage / limit) * 100;
}

export function calculateAllUsagePercentages(
  metrics: UsageMetrics,
  limits: UsageLimits
): UsagePercentage {
  return {
    apiCall: calculateUsagePercentage(metrics.apiCall, limits.apiCall),
    storage: calculateUsagePercentage(metrics.storage, limits.storage),
    bandwidth: calculateUsagePercentage(metrics.bandwidth, limits.bandwidth),
    compute: calculateUsagePercentage(metrics.compute, limits.compute),
  };
}

export function isLimitExceeded(
  usage: number,
  limit: number | null | undefined
): boolean {
  if (limit === null || limit === undefined || limit <= 0) return false;
  return usage > limit;
}

export function isThresholdReached(
  usage: number,
  limit: number | null | undefined,
  threshold: number
): boolean {
  if (limit === null || limit === undefined || limit <= 0) return false;
  const percentage = calculateUsagePercentage(usage, limit);
  return percentage !== null && percentage >= threshold;
}

export function getUsageTypeFromEventType(eventType: string): UsageType {
  const mapping: Record<string, UsageType> = {
    API_CALL: 'apiCall',
    STORAGE: 'storage',
    BANDWIDTH: 'bandwidth',
    COMPUTE: 'compute',
  };
  return mapping[eventType] || 'apiCall';
}

export function generateInvoiceNumber(teamId: string, date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const random = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `INV-${year}${month}${day}-${random}`;
}

export function getBillingCycleDays(cycle: 'MONTHLY' | 'QUARTERLY' | 'ANNUALLY'): number {
  const days: Record<string, number> = {
    MONTHLY: 30,
    QUARTERLY: 90,
    ANNUALLY: 365,
  };
  return days[cycle] || 30;
}

export function calculateNextBillingDate(
  startDate: Date,
  cycle: 'MONTHLY' | 'QUARTERLY' | 'ANNUALLY'
): Date {
  const nextDate = new Date(startDate);
  switch (cycle) {
    case 'MONTHLY':
      nextDate.setMonth(nextDate.getMonth() + 1);
      break;
    case 'QUARTERLY':
      nextDate.setMonth(nextDate.getMonth() + 3);
      break;
    case 'ANNUALLY':
      nextDate.setFullYear(nextDate.getFullYear() + 1);
      break;
  }
  return nextDate;
}

export function calculatePeriodEnd(
  startDate: Date,
  cycle: 'MONTHLY' | 'QUARTERLY' | 'ANNUALLY'
): Date {
  const endDate = new Date(startDate);
  switch (cycle) {
    case 'MONTHLY':
      endDate.setMonth(endDate.getMonth() + 1);
      break;
    case 'QUARTERLY':
      endDate.setMonth(endDate.getMonth() + 3);
      break;
    case 'ANNUALLY':
      endDate.setFullYear(endDate.getFullYear() + 1);
      break;
  }
  endDate.setMilliseconds(endDate.getMilliseconds() - 1);
  return endDate;
}

export function isDateInRange(date: Date, range: DateRange): boolean {
  return date >= range.start && date <= range.end;
}

export function calculateDaysRemaining(endDate: Date): number {
  const now = new Date();
  const diff = endDate.getTime() - now.getTime();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

export function validate<T>(data: T, rules: ValidationRule<T>[]): ValidationResult {
  const errors: ValidationResult['errors'] = [];

  for (const rule of rules) {
    const value = data[rule.field];
    
    if (rule.required && (value === null || value === undefined || value === '')) {
      errors.push({
        field: String(rule.field),
        message: `${String(rule.field)} is required`,
      });
      continue;
    }

    if (value !== undefined && value !== null && !rule.validator(value)) {
      errors.push({
        field: String(rule.field),
        message: rule.message,
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function validateOrThrow<T>(data: T, rules: ValidationRule<T>[]): void {
  const result = validate(data, rules);
  if (!result.valid) {
    throw new ValidationError('Validation failed', {
      errors: result.errors,
    });
  }
}

export function buildPaginatedResult<T>(
  items: T[],
  total: number,
  page: number = 1,
  pageSize: number = 20
): PaginatedResult<T> {
  const hasMore = page * pageSize < total;
  return {
    items,
    total,
    page,
    pageSize,
    hasMore,
  };
}

export function mergeLimits(base: UsageLimits, override: Partial<UsageLimits>): UsageLimits {
  return {
    apiCall: override.apiCall !== undefined ? override.apiCall : base.apiCall,
    storage: override.storage !== undefined ? override.storage : base.storage,
    bandwidth: override.bandwidth !== undefined ? override.bandwidth : base.bandwidth,
    compute: override.compute !== undefined ? override.compute : base.compute,
  };
}

export function sumMetrics(...metrics: UsageMetrics[]): UsageMetrics {
  return metrics.reduce(
    (acc, curr) => ({
      apiCall: acc.apiCall + curr.apiCall,
      storage: acc.storage + curr.storage,
      bandwidth: acc.bandwidth + curr.bandwidth,
      compute: acc.compute + curr.compute,
    }),
    { apiCall: 0, storage: 0, bandwidth: 0, compute: 0 }
  );
}
