import { PrismaClient, UsageEvent, UsagePeriod, UsageEventType, UsagePeriodStatus } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { BaseRepository, PrismaTransaction } from './base.repository';
import { NotFoundError } from '../errors';
import { UsageType, UsageLimits, UsageMetrics, DEFAULT_THRESHOLDS } from '../types';
import {
  getUsageTypeFromEventType,
} from '../utils';
import { limitsService, thresholdService } from '../services/shared.service';
import { globalCache, buildCacheKey, cacheInvalidator, SHORT_TTL_MS } from '../services/cache.service';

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
    const cacheKey = buildCacheKey('usage_period', 'active', teamId);
    return globalCache.getOrSet(
      cacheKey,
      () => this.prisma.usagePeriod.findFirst({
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
      }),
      { ttlMs: SHORT_TTL_MS }
    );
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
    return limitsService.getMetricsFromPeriod(period);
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
    return limitsService.mergeHierarchicalLimits({
      period: {
        apiCallLimit: period.apiCallLimit,
        storageLimit: period.storageLimit,
        bandwidthLimit: period.bandwidthLimit,
        computeLimit: period.computeLimit,
      },
      subscription: {
        apiCallLimit: period.subscription.apiCallLimit,
        storageLimit: period.subscription.storageLimit,
        bandwidthLimit: period.subscription.bandwidthLimit,
        computeLimit: period.subscription.computeLimit,
      },
      plan: {
        apiCallLimit: period.subscription.plan.apiCallLimit,
        storageLimit: period.subscription.plan.storageLimit,
        bandwidthLimit: period.subscription.plan.bandwidthLimit,
        computeLimit: period.subscription.plan.computeLimit,
      },
    });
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
    const metrics = limitsService.getMetricsFromPeriod(period);
    const result = thresholdService.checkThresholds(metrics, limits, thresholds);
    
    return {
      exceeded: result.exceeded,
      critical: result.critical,
      warning: result.warning,
      percentages: result.percentages,
    };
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
    const period = await this.findByIdOrThrow(periodId);
    
    const updated = await this.update(periodId, {
      status: UsagePeriodStatus.COMPLETED,
      actualCost,
    });

    cacheInvalidator.invalidateUsage(period.teamId, periodId);

    return updated;
  }

  async create(data: {
    teamId: string;
    subscriptionId: string;
    periodStart: Date;
    periodEnd: Date;
    apiCallLimit?: number;
    storageLimit?: number;
    bandwidthLimit?: number;
    computeLimit?: number;
  }, include?: unknown): Promise<UsagePeriod> {
    const created = await super.create(data, include);
    cacheInvalidator.invalidateUsage(data.teamId, created.id);
    return created;
  }

  async update(id: string, data: Partial<{
    status: UsagePeriodStatus;
    apiCallUsage: number;
    storageUsage: number;
    bandwidthUsage: number;
    computeUsage: number;
    estimatedCost: Decimal;
    actualCost: Decimal;
    periodEnd: Date;
  }>, include?: unknown): Promise<UsagePeriod> {
    const period = await this.findByIdOrThrow(id);
    const updated = await super.update(id, data, include);
    cacheInvalidator.invalidateUsage(period.teamId, id);
    return updated;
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

    const event = await this.create({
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

    cacheInvalidator.invalidateUsage(teamId);

    return event;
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
