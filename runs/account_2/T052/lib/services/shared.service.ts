import { Decimal } from '@prisma/client/runtime/library';
import { UsageType, UsageLimits, UsageMetrics, UsagePercentage, UsageThreshold, DEFAULT_THRESHOLDS } from '../types';
import {
  calculateUsagePercentage,
  calculateAllUsagePercentages,
  isLimitExceeded,
  isThresholdReached,
  mergeLimits,
} from '../utils';

export interface LimitSource {
  apiCallLimit?: number | null;
  storageLimit?: number | null;
  bandwidthLimit?: number | null;
  computeLimit?: number | null;
}

export interface HierarchicalLimitSource {
  period?: LimitSource;
  subscription?: LimitSource;
  plan?: LimitSource;
}

export interface ThresholdCheckResult {
  exceeded: UsageType[];
  critical: UsageType[];
  warning: UsageType[];
  percentages: UsagePercentage;
  details: Record<UsageType, {
    usage: number;
    limit: number | null;
    percentage: number | null;
    level: 'ok' | 'warning' | 'critical' | 'exceeded';
  }>;
}

export interface UsageStatusSummary {
  limits: UsageLimits;
  usage: UsageMetrics;
  percentages: UsagePercentage;
  status: {
    exceeded: UsageType[];
    critical: UsageType[];
    warning: UsageType[];
  };
}

const USAGE_TYPES: UsageType[] = ['apiCall', 'storage', 'bandwidth', 'compute'];

export class LimitsService {
  extractLimits(source: LimitSource): UsageLimits {
    return {
      apiCall: source.apiCallLimit ?? null,
      storage: source.storageLimit ?? null,
      bandwidth: source.bandwidthLimit ?? null,
      compute: source.computeLimit ?? null,
    };
  }

  mergeHierarchicalLimits(sources: HierarchicalLimitSource): UsageLimits {
    const periodLimits = sources.period ? this.extractLimits(sources.period) : null;
    const subscriptionLimits = sources.subscription ? this.extractLimits(sources.subscription) : null;
    const planLimits = sources.plan ? this.extractLimits(sources.plan) : null;

    const result: UsageLimits = {
      apiCall: null,
      storage: null,
      bandwidth: null,
      compute: null,
    };

    for (const type of USAGE_TYPES) {
      result[type] = periodLimits?.[type] ?? subscriptionLimits?.[type] ?? planLimits?.[type] ?? null;
    }

    return result;
  }

  mergeLimits(base: UsageLimits, override: Partial<UsageLimits>): UsageLimits {
    return mergeLimits(base, override);
  }

  hasLimit(limits: UsageLimits, type: UsageType): boolean {
    const limit = limits[type];
    return limit !== null && limit !== undefined && limit > 0;
  }

  getAllLimits(limits: UsageLimits): { type: UsageType; limit: number | null }[] {
    return USAGE_TYPES.map((type) => ({
      type,
      limit: limits[type],
    }));
  }

  getMetricsFromPeriod(period: {
    apiCallUsage: number;
    storageUsage: number;
    bandwidthUsage: number;
    computeUsage: number;
  }): UsageMetrics {
    return {
      apiCall: period.apiCallUsage,
      storage: period.storageUsage,
      bandwidth: period.bandwidthUsage,
      compute: period.computeUsage,
    };
  }
}

export class ThresholdService {
  constructor(private readonly defaultThresholds: UsageThreshold = DEFAULT_THRESHOLDS) {}

  checkThresholds(
    usage: UsageMetrics,
    limits: UsageLimits,
    thresholds: UsageThreshold = this.defaultThresholds
  ): ThresholdCheckResult {
    const percentages = calculateAllUsagePercentages(usage, limits);
    const exceeded: UsageType[] = [];
    const critical: UsageType[] = [];
    const warning: UsageType[] = [];
    const details: ThresholdCheckResult['details'] = {} as ThresholdCheckResult['details'];

    for (const type of USAGE_TYPES) {
      const u = usage[type];
      const l = limits[type];
      const p = percentages[type];

      let level: 'ok' | 'warning' | 'critical' | 'exceeded' = 'ok';

      if (this.hasLimit(l)) {
        if (isLimitExceeded(u, l)) {
          level = 'exceeded';
          exceeded.push(type);
        } else if (isThresholdReached(u, l, thresholds.critical)) {
          level = 'critical';
          critical.push(type);
        } else if (isThresholdReached(u, l, thresholds.warning)) {
          level = 'warning';
          warning.push(type);
        }
      }

      details[type] = {
        usage: u,
        limit: l,
        percentage: p,
        level,
      };
    }

    return {
      exceeded,
      critical,
      warning,
      percentages,
      details,
    };
  }

  checkSingleThreshold(
    usage: number,
    limit: number | null | undefined,
    thresholds: UsageThreshold = this.defaultThresholds
  ): 'ok' | 'warning' | 'critical' | 'exceeded' {
    if (!this.hasLimit(limit)) {
      return 'ok';
    }

    if (isLimitExceeded(usage, limit)) {
      return 'exceeded';
    }

    const percentage = calculateUsagePercentage(usage, limit);
    if (percentage === null) {
      return 'ok';
    }

    if (percentage >= thresholds.exceeded) {
      return 'exceeded';
    }
    if (percentage >= thresholds.critical) {
      return 'critical';
    }
    if (percentage >= thresholds.warning) {
      return 'warning';
    }

    return 'ok';
  }

  isOverage(usage: number, limit: number | null | undefined): boolean {
    return isLimitExceeded(usage, limit);
  }

  isWarning(usage: number, limit: number | null | undefined, warningThreshold?: number): boolean {
    if (!this.hasLimit(limit)) return false;
    const threshold = warningThreshold ?? this.defaultThresholds.warning;
    return isThresholdReached(usage, limit, threshold) && !this.isOverage(usage, limit);
  }

  isCritical(usage: number, limit: number | null | undefined, criticalThreshold?: number): boolean {
    if (!this.hasLimit(limit)) return false;
    const threshold = criticalThreshold ?? this.defaultThresholds.critical;
    return isThresholdReached(usage, limit, threshold) && !this.isOverage(usage, limit);
  }

  getPercentage(usage: number, limit: number | null | undefined): number | null {
    return calculateUsagePercentage(usage, limit);
  }

  private hasLimit(limit: number | null | undefined): boolean {
    return limit !== null && limit !== undefined && limit > 0;
  }

  buildStatusSummary(
    limits: UsageLimits,
    usage: UsageMetrics,
    thresholds?: UsageThreshold
  ): UsageStatusSummary {
    const check = this.checkThresholds(usage, limits, thresholds);
    return {
      limits,
      usage,
      percentages: check.percentages,
      status: {
        exceeded: check.exceeded,
        critical: check.critical,
        warning: check.warning,
      },
    };
  }
}

export class OverageService {
  constructor(
    private readonly defaultOverageEnabled: boolean = true,
    private readonly defaultHardCap: boolean = true
  ) {}

  checkProjection(
    currentUsage: number,
    limit: number | null | undefined,
    additionalQuantity: number = 1,
    options: {
      hardCap?: boolean;
      allowOverage?: boolean;
    } = {}
  ): {
    projectedUsage: number;
    willExceed: boolean;
    isHardCap: boolean;
    overageAmount: number;
  } {
    const projectedUsage = currentUsage + additionalQuantity;
    const hasLimit = limit !== null && limit !== undefined && limit > 0;
    
    let willExceed = false;
    let overageAmount = 0;

    if (hasLimit) {
      willExceed = projectedUsage > limit;
      overageAmount = willExceed ? projectedUsage - limit : 0;
    }

    const isHardCap = options.hardCap ?? this.defaultHardCap;

    return {
      projectedUsage,
      willExceed,
      isHardCap,
      overageAmount,
    };
  }

  shouldBlock(
    currentUsage: number,
    limit: number | null | undefined,
    additionalQuantity: number = 1,
    options: {
      hardCap?: boolean;
      allowOverage?: boolean;
    } = {}
  ): boolean {
    const projection = this.checkProjection(currentUsage, limit, additionalQuantity, options);
    
    if (!projection.willExceed) {
      return false;
    }

    const allowOverage = options.allowOverage ?? !this.defaultHardCap;
    if (allowOverage) {
      return false;
    }

    return projection.isHardCap;
  }

  calculateOverageCost(
    overageQuantity: number,
    pricePerUnit: Decimal | number,
    type: UsageType
  ): Decimal {
    const price = typeof pricePerUnit === 'number' ? new Decimal(pricePerUnit) : pricePerUnit;
    return price.mul(overageQuantity);
  }
}

export const limitsService = new LimitsService();
export const thresholdService = new ThresholdService();
export const overageService = new OverageService();
