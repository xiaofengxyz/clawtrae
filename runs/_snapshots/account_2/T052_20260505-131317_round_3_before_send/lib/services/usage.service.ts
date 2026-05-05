import { PrismaClient, UsageEventType, SubscriptionStatus, UsagePeriodStatus } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import prisma from '../prisma';
import { repositories } from '../repositories';
import {
  NotFoundError,
  UsageLimitExceededError,
  SubscriptionError,
  ConflictError,
} from '../errors';
import {
  UsageType,
  UsageLimits,
  UsageMetrics,
  UsagePercentage,
  DEFAULT_THRESHOLDS,
  UsageThreshold,
  OverageConfig,
} from '../types';
import {
  getUsageTypeFromEventType,
  calculateUsagePercentage,
  isLimitExceeded,
  isThresholdReached,
  sumMetrics,
  mergeLimits,
  calculatePeriodEnd,
  calculateNextBillingDate,
} from '../utils';

export interface RecordUsageOptions {
  quantity?: number;
  value?: Decimal;
  resourceId?: string;
  unit?: string;
  metadata?: Record<string, unknown>;
  timestamp?: Date;
  allowOverage?: boolean;
  hardCap?: boolean;
}

export interface UsageStatus {
  teamId: string;
  periodId: string;
  limits: UsageLimits;
  usage: UsageMetrics;
  percentages: UsagePercentage;
  status: {
    exceeded: UsageType[];
    critical: UsageType[];
    warning: UsageType[];
  };
  period: {
    start: Date;
    end: Date;
    daysRemaining: number;
  };
}

export class UsageService {
  constructor(private readonly prismaClient: PrismaClient = prisma) {}

  async getOrCreateActivePeriod(
    teamId: string,
    subscriptionId?: string
  ) {
    const existingPeriod = await repositories.usagePeriod.findActiveByTeamId(teamId);
    if (existingPeriod) {
      return existingPeriod;
    }

    const subscription = subscriptionId
      ? await this.prismaClient.teamSubscription.findUnique({
          where: { id: subscriptionId },
          include: { plan: true },
        })
      : await repositories.teamSubscription.findActiveByTeamId(teamId);

    if (!subscription) {
      throw new NotFoundError('No active subscription found for team', { teamId });
    }

    if (subscription.status !== SubscriptionStatus.ACTIVE) {
      throw new SubscriptionError(
        `Cannot create usage period for subscription in ${subscription.status} status`,
        subscription.status
      );
    }

    const now = new Date();
    const periodStart = now;
    const periodEnd = calculatePeriodEnd(now, subscription.plan.billingCycle);

    const limits: UsageLimits = {
      apiCall: subscription.apiCallLimit ?? subscription.plan.apiCallLimit,
      storage: subscription.storageLimit ?? subscription.plan.storageLimit,
      bandwidth: subscription.bandwidthLimit ?? subscription.plan.bandwidthLimit,
      compute: subscription.computeLimit ?? subscription.plan.computeLimit,
    };

    return repositories.usagePeriod.create({
      teamId,
      subscriptionId: subscription.id,
      periodStart,
      periodEnd,
      apiCallLimit: limits.apiCall,
      storageLimit: limits.storageLimit,
      bandwidthLimit: limits.bandwidth,
      computeLimit: limits.compute,
    });
  }

  async recordUsage(
    teamId: string,
    eventType: UsageEventType,
    options?: RecordUsageOptions
  ) {
    const usageType = getUsageTypeFromEventType(eventType);
    const quantity = options?.quantity ?? 1;

    const period = await this.getOrCreateActivePeriod(teamId);

    const limits: UsageLimits = {
      apiCall: period.apiCallLimit,
      storage: period.storageLimit,
      bandwidth: period.bandwidthLimit,
      compute: period.computeLimit,
    };

    const currentUsage: UsageMetrics = {
      apiCall: period.apiCallUsage,
      storage: period.storageUsage,
      bandwidth: period.bandwidthUsage,
      compute: period.computeUsage,
    };

    const projectedUsage = {
      ...currentUsage,
      [usageType]: currentUsage[usageType] + quantity,
    };

    const limit = limits[usageType];
    const hardCap = options?.hardCap ?? true;

    if (limit !== null && limit !== undefined && limit > 0) {
      if (isLimitExceeded(projectedUsage[usageType], limit)) {
        if (hardCap) {
          throw new UsageLimitExceededError(
            `${usageType} usage limit exceeded`,
            usageType,
            projectedUsage[usageType],
            limit
          );
        }
      }
    }

    return this.prismaClient.$transaction(async (tx) => {
      const txPrisma = tx as PrismaClient;

      const updatedPeriod = await txPrisma.usagePeriod.update({
        where: { id: period.id },
        data: {
          [`${usageType}Usage`]: { increment: quantity },
        },
      });

      const event = await txPrisma.usageEvent.create({
        data: {
          teamId,
          periodId: period.id,
          eventType,
          resourceId: options?.resourceId,
          quantity,
          unit: options?.unit,
          value: options?.value,
          metadata: options?.metadata,
          timestamp: options?.timestamp ?? new Date(),
        },
      });

      return {
        period: updatedPeriod,
        event,
        limits,
        previousUsage: currentUsage[usageType],
        newUsage: projectedUsage[usageType],
        isOverage: limit !== null && limit !== undefined && limit > 0 && projectedUsage[usageType] > limit,
      };
    });
  }

  async getUsageStatus(teamId: string): Promise<UsageStatus> {
    const period = await repositories.usagePeriod.findActiveByTeamId(teamId);

    if (!period) {
      throw new NotFoundError('No active usage period found for team', { teamId });
    }

    const limits: UsageLimits = {
      apiCall: period.apiCallLimit,
      storage: period.storageLimit,
      bandwidth: period.bandwidthLimit,
      compute: period.computeLimit,
    };

    const usage: UsageMetrics = {
      apiCall: period.apiCallUsage,
      storage: period.storageUsage,
      bandwidth: period.bandwidthUsage,
      compute: period.computeUsage,
    };

    const percentages: UsagePercentage = {
      apiCall: calculateUsagePercentage(usage.apiCall, limits.apiCall),
      storage: calculateUsagePercentage(usage.storage, limits.storage),
      bandwidth: calculateUsagePercentage(usage.bandwidth, limits.bandwidth),
      compute: calculateUsagePercentage(usage.compute, limits.compute),
    };

    const exceeded: UsageType[] = [];
    const critical: UsageType[] = [];
    const warning: UsageType[] = [];

    const types: UsageType[] = ['apiCall', 'storage', 'bandwidth', 'compute'];

    for (const type of types) {
      const u = usage[type];
      const l = limits[type];

      if (isLimitExceeded(u, l)) {
        exceeded.push(type);
      } else if (isThresholdReached(u, l, DEFAULT_THRESHOLDS.critical)) {
        critical.push(type);
      } else if (isThresholdReached(u, l, DEFAULT_THRESHOLDS.warning)) {
        warning.push(type);
      }
    }

    const now = new Date();
    const daysRemaining = Math.max(
      0,
      Math.ceil((period.periodEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
    );

    return {
      teamId,
      periodId: period.id,
      limits,
      usage,
      percentages,
      status: { exceeded, critical, warning },
      period: {
        start: period.periodStart,
        end: period.periodEnd,
        daysRemaining,
      },
    };
  }

  async checkThresholds(
    teamId: string,
    thresholds: UsageThreshold = DEFAULT_THRESHOLDS
  ) {
    const status = await this.getUsageStatus(teamId);
    const types: UsageType[] = ['apiCall', 'storage', 'bandwidth', 'compute'];

    const results = types.map((type) => {
      const usage = status.usage[type];
      const limit = status.limits[type];
      const percentage = status.percentages[type];

      let level: 'ok' | 'warning' | 'critical' | 'exceeded' = 'ok';

      if (percentage !== null) {
        if (percentage >= thresholds.exceeded) {
          level = 'exceeded';
        } else if (percentage >= thresholds.critical) {
          level = 'critical';
        } else if (percentage >= thresholds.warning) {
          level = 'warning';
        }
      }

      return {
        type,
        usage,
        limit,
        percentage,
        level,
      };
    });

    return {
      teamId,
      periodId: status.periodId,
      thresholds,
      results,
      hasWarning: results.some((r) => r.level === 'warning'),
      hasCritical: results.some((r) => r.level === 'critical'),
      hasExceeded: results.some((r) => r.level === 'exceeded'),
      period: status.period,
    };
  }

  async aggregateUsage(
    teamId: string,
    options?: {
      startDate?: Date;
      endDate?: Date;
      eventType?: UsageEventType;
    }
  ) {
    const where: Record<string, unknown> = { teamId };

    if (options?.eventType) {
      where.eventType = options.eventType;
    }

    if (options?.startDate || options?.endDate) {
      where.timestamp = {} as Record<string, Date>;
      if (options.startDate) {
        (where.timestamp as Record<string, Date>).gte = options.startDate;
      }
      if (options.endDate) {
        (where.timestamp as Record<string, Date>).lte = options.endDate;
      }
    }

    const events = await this.prismaClient.usageEvent.findMany({
      where: where as Record<string, unknown>,
      orderBy: { timestamp: 'asc' },
    });

    const byType = new Map<UsageEventType, { count: number; totalQuantity: number; totalValue: Decimal }>();
    let totalQuantity = 0;
    let totalValue = new Decimal(0);

    for (const event of events) {
      const existing = byType.get(event.eventType) || { count: 0, totalQuantity: 0, totalValue: new Decimal(0) };
      byType.set(event.eventType, {
        count: existing.count + 1,
        totalQuantity: existing.totalQuantity + (event.quantity || 0),
        totalValue: existing.totalValue.add(event.value || new Decimal(0)),
      });
      totalQuantity += event.quantity || 0;
      totalValue = totalValue.add(event.value || new Decimal(0));
    }

    return {
      teamId,
      totalEvents: events.length,
      totalQuantity,
      totalValue,
      byType: Object.fromEntries(byType.entries()),
      startDate: options?.startDate,
      endDate: options?.endDate,
    };
  }

  async resetPeriodUsage(periodId: string) {
    return repositories.usagePeriod.update(periodId, {
      apiCallUsage: 0,
      storageUsage: 0,
      bandwidthUsage: 0,
      computeUsage: 0,
      estimatedCost: new Decimal(0),
    });
  }

  async closePeriod(periodId: string, actualCost: Decimal) {
    const period = await repositories.usagePeriod.findByIdOrThrow(periodId);

    if (period.status !== UsagePeriodStatus.ACTIVE) {
      throw new ConflictError(`Cannot close period in ${period.status} status`, {
        status: period.status,
      });
    }

    return repositories.usagePeriod.update(periodId, {
      status: UsagePeriodStatus.COMPLETED,
      actualCost,
      periodEnd: new Date(),
    });
  }
}

export const usageService = new UsageService();
