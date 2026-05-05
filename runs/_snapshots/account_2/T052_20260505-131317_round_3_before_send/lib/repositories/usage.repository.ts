import { PrismaClient, UsageEvent, UsagePeriod, UsageEventType, UsagePeriodStatus } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { BaseRepository, PrismaTransaction } from './base.repository';
import { NotFoundError, UsageLimitExceededError, SubscriptionError } from '../errors';
import { UsageType, UsageLimits, UsageMetrics, DEFAULT_THRESHOLDS } from '../types';
import {
  getUsageTypeFromEventType,
  isLimitExceeded,
  isThresholdReached,
  calculateUsagePercentage,
} from '../utils';

export class UsagePeriodRepository extends BaseRepository<
  UsagePeriod,
  {
    teamId: string;
    subscriptionId: string;
    periodStart: Date;
    periodEnd: Date;
    apiCallLimit?: number;
    storageLimit?: number;
    bandwidthLimit?: number;
    computeLimit?: number;
  },
  Partial<{
    status: UsagePeriodStatus;
    apiCallUsage: number;
    storageUsage: number;
    bandwidthUsage: number;
    computeUsage: number;
    estimatedCost: Decimal;
    actualCost: Decimal;
    periodEnd: Date;
  }>,
  { id?: string; teamId?: string; subscriptionId?: string; status?: UsagePeriodStatus }
> {
  constructor(prisma: PrismaClient) {
    super(prisma, 'usagePeriod');
  }

  async findActiveByTeamId(teamId: string) {
    const period = await this.prisma.usagePeriod.findFirst({
      where: {
        teamId,
        status: UsagePeriodStatus.ACTIVE,
      },
      include: {
        subscription: {
          include: {
            plan: true,
          },
        },
      },
    });
    return period;
  }

  async getActiveByTeamIdOrThrow(teamId: string) {
    const period = await this.findActiveByTeamId(teamId);
    if (!period) {
      throw new NotFoundError('No active usage period found for team', { teamId });
    }
    return period;
  }

  async findByDate(teamId: string, date: Date) {
    return this.prisma.usagePeriod.findFirst({
      where: {
        teamId,
        periodStart: { lte: date },
        periodEnd: { gte: date },
      },
      include: {
        subscription: {
          include: {
            plan: true,
          },
        },
      },
    });
  }

  async getCurrentMetrics(periodId: string): Promise<UsageMetrics> {
    const period = await this.findByIdOrThrow(periodId);
    return {
      apiCall: period.apiCallUsage,
      storage: period.storageUsage,
      bandwidth: period.bandwidthUsage,
      compute: period.computeUsage,
    };
  }

  async getLimits(period: {
    subscription: {
      plan: { apiCallLimit?: number; storageLimit?: number; bandwidthLimit?: number; computeLimit?: number };
      apiCallLimit?: number;
      storageLimit?: number;
      bandwidthLimit?: number;
      computeLimit?: number;
    };
    apiCallLimit?: number;
    storageLimit?: number;
    bandwidthLimit?: number;
    computeLimit?: number;
  }): Promise<UsageLimits> {
    const periodLimits: UsageLimits = {
      apiCall: period.apiCallLimit,
      storage: period.storageLimit,
      bandwidth: period.bandwidthLimit,
      compute: period.computeLimit,
    };

    if (
      periodLimits.apiCall !== null &&
      periodLimits.storage !== null &&
      periodLimits.bandwidth !== null &&
      periodLimits.compute !== null
    ) {
      return periodLimits;
    }

    const sub = period.subscription;
    const subLimits: UsageLimits = {
      apiCall: sub.apiCallLimit,
      storage: sub.storageLimit,
      bandwidth: sub.bandwidthLimit,
      compute: sub.computeLimit,
    };

    if (
      subLimits.apiCall !== null &&
      subLimits.storage !== null &&
      subLimits.bandwidth !== null &&
      subLimits.compute !== null
    ) {
      return subLimits;
    }

    const planLimits: UsageLimits = {
      apiCall: sub.plan.apiCallLimit,
      storage: sub.plan.storageLimit,
      bandwidth: sub.plan.bandwidthLimit,
      compute: sub.plan.computeLimit,
    };

    return {
      apiCall: periodLimits.apiCall ?? subLimits.apiCall ?? planLimits.apiCall,
      storage: periodLimits.storage ?? subLimits.storage ?? planLimits.storage,
      bandwidth: periodLimits.bandwidth ?? subLimits.bandwidth ?? planLimits.bandwidth,
      compute: periodLimits.compute ?? subLimits.compute ?? planLimits.compute,
    };
  }

  async checkUsageAndThresholds(
    period: {
      id: string;
      teamId: string;
      apiCallUsage: number;
      storageUsage: number;
      bandwidthUsage: number;
      computeUsage: number;
    },
    limits: UsageLimits,
    thresholds = DEFAULT_THRESHOLDS
  ): Promise<{
    exceeded: UsageType[];
    critical: UsageType[];
    warning: UsageType[];
    percentages: Record<UsageType, number | null>;
  }> {
    const metrics: UsageMetrics = {
      apiCall: period.apiCallUsage,
      storage: period.storageUsage,
      bandwidth: period.bandwidthUsage,
      compute: period.computeUsage,
    };

    const exceeded: UsageType[] = [];
    const critical: UsageType[] = [];
    const warning: UsageType[] = [];
    const percentages: Record<UsageType, number | null> = {
      apiCall: null,
      storage: null,
      bandwidth: null,
      compute: null,
    };

    const types: UsageType[] = ['apiCall', 'storage', 'bandwidth', 'compute'];

    for (const type of types) {
      const usage = metrics[type];
      const limit = limits[type];
      
      percentages[type] = calculateUsagePercentage(usage, limit);

      if (isLimitExceeded(usage, limit)) {
        exceeded.push(type);
      } else if (isThresholdReached(usage, limit, thresholds.critical)) {
        critical.push(type);
      } else if (isThresholdReached(usage, limit, thresholds.warning)) {
        warning.push(type);
      }
    }

    return { exceeded, critical, warning, percentages };
  }

  async incrementUsage(
    periodId: string,
    usageType: UsageType,
    quantity: number = 1,
    tx?: PrismaTransaction
  ): Promise<UsagePeriod> {
    const prisma = tx || this.prisma;
    
    const fieldMap: Record<UsageType, string> = {
      apiCall: 'apiCallUsage',
      storage: 'storageUsage',
      bandwidth: 'bandwidthUsage',
      compute: 'computeUsage',
    };

    const field = fieldMap[usageType];

    const updated = await (prisma.usagePeriod as unknown as {
      update: (args: {
        where: { id: string };
        data: Record<string, { increment: number }>;
      }) => Promise<UsagePeriod>;
    }).update({
      where: { id: periodId },
      data: {
        [field]: { increment: quantity },
      },
    });

    return updated;
  }

  async completePeriod(periodId: string, actualCost: Decimal) {
    return this.update(periodId, {
      status: UsagePeriodStatus.COMPLETED,
      actualCost,
    });
  }
}

export class UsageEventRepository extends BaseRepository<
  UsageEvent,
  {
    teamId: string;
    periodId?: string;
    eventType: UsageEventType;
    resourceId?: string;
    quantity?: number;
    unit?: string;
    value?: Decimal;
    metadata?: unknown;
    timestamp?: Date;
  },
  Partial<{
    periodId: string;
    metadata: unknown;
  }>,
  { id?: string; teamId?: string; periodId?: string; eventType?: UsageEventType }
> {
  constructor(prisma: PrismaClient) {
    super(prisma, 'usageEvent');
  }

  async recordEvent(
    teamId: string,
    eventType: UsageEventType,
    options?: {
      quantity?: number;
      value?: Decimal;
      resourceId?: string;
      unit?: string;
      metadata?: unknown;
      timestamp?: Date;
      periodId?: string;
    }
  ): Promise<UsageEvent> {
    const timestamp = options?.timestamp || new Date();

    return this.create({
      teamId,
      periodId: options?.periodId,
      eventType,
      resourceId: options?.resourceId,
      quantity: options?.quantity || 1,
      unit: options?.unit,
      value: options?.value,
      metadata: options?.metadata as Record<string, unknown>,
      timestamp,
    });
  }

  async getEventsByPeriod(periodId: string, options?: {
    eventType?: UsageEventType;
    startDate?: Date;
    endDate?: Date;
    limit?: number;
  }) {
    const where: Record<string, unknown> = { periodId };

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

    return this.findMany(where as typeof this.findMany extends (a: infer W, b: unknown) => unknown ? W : never, {
      orderBy: { timestamp: 'desc' },
      limit: options?.limit,
    });
  }

  async aggregateByPeriod(
    periodId: string,
    eventType?: UsageEventType
  ): Promise<{ totalQuantity: number; totalValue: Decimal }> {
    const where: Record<string, unknown> = { periodId };
    if (eventType) {
      where.eventType = eventType;
    }

    const events = await this.findMany(where as typeof this.findMany extends (a: infer W, b: unknown) => unknown ? W : never);

    const totalQuantity = events.reduce((sum, e) => sum + (e.quantity || 0), 0);
    const totalValue = events.reduce((sum, e) => sum.add(e.value || new Decimal(0)), new Decimal(0));

    return { totalQuantity, totalValue };
  }
}
