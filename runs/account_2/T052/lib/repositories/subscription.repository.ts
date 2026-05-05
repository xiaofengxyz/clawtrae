import { PrismaClient, SubscriptionPlan, TeamSubscription, SubscriptionStatus, BillingCycle } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { BaseRepository } from './base.repository';
import { NotFoundError, ConflictError, ValidationError, SubscriptionError } from '../errors';
import { UsageLimits } from '../types';
import { calculateNextBillingDate, calculatePeriodEnd, mergeLimits } from '../utils';
import { validateSubscriptionTransition } from '../services';
import { limitsService } from '../services/shared.service';
import { globalCache, buildCacheKey, cacheInvalidator, SHORT_TTL_MS, DEFAULT_TTL_MS } from '../services/cache.service';

export class SubscriptionPlanRepository extends BaseRepository<
  SubscriptionPlan,
  {
    name: string;
    slug: string;
    description?: string;
    billingCycle: BillingCycle;
    basePrice: Decimal;
    currency?: string;
    apiCallLimit?: number;
    storageLimit?: number;
    bandwidthLimit?: number;
    computeLimit?: number;
  },
  Partial<{
    name: string;
    slug: string;
    description: string;
    basePrice: Decimal;
    apiCallLimit: number;
    storageLimit: number;
    bandwidthLimit: number;
    computeLimit: number;
    isActive: boolean;
  }>,
  { id?: string; slug?: string; isActive?: boolean }
> {
  constructor(prisma: PrismaClient) {
    super(prisma, 'subscriptionPlan');
  }

  async findBySlug(slug: string): Promise<SubscriptionPlan | null> {
    const cacheKey = buildCacheKey('subscription_plan', 'slug', slug);
    return globalCache.getOrSet(
      cacheKey,
      () => this.findOne({ slug }),
      { ttlMs: DEFAULT_TTL_MS }
    );
  }

  async findActiveBySlug(slug: string): Promise<SubscriptionPlan | null> {
    const cacheKey = buildCacheKey('subscription_plan', 'active_slug', slug);
    return globalCache.getOrSet(
      cacheKey,
      () => this.findOne({ slug, isActive: true }),
      { ttlMs: DEFAULT_TTL_MS }
    );
  }

  async listActive(): Promise<SubscriptionPlan[]> {
    const cacheKey = buildCacheKey('subscription_plan', 'active_all');
    return globalCache.getOrSet(
      cacheKey,
      () => this.findMany({ isActive: true }, { orderBy: { basePrice: 'asc' } }),
      { ttlMs: DEFAULT_TTL_MS }
    );
  }

  async getLimits(planId: string): Promise<UsageLimits> {
    const plan = await this.findByIdOrThrow(planId);
    return limitsService.extractLimits({
      apiCallLimit: plan.apiCallLimit,
      storageLimit: plan.storageLimit,
      bandwidthLimit: plan.bandwidthLimit,
      computeLimit: plan.computeLimit,
    });
  }
}

export class TeamSubscriptionRepository extends BaseRepository<
  TeamSubscription,
  {
    teamId: string;
    planId: string;
    status?: SubscriptionStatus;
    apiCallLimit?: number;
    storageLimit?: number;
    bandwidthLimit?: number;
    computeLimit?: number;
    startDate: Date;
    endDate?: Date;
    nextBillingDate?: Date;
    trialEndDate?: Date;
  },
  Partial<{
    status: SubscriptionStatus;
    apiCallLimit: number;
    storageLimit: number;
    bandwidthLimit: number;
    computeLimit: number;
    endDate: Date;
    nextBillingDate: Date;
    trialEndDate: Date;
    cancelledAt: Date;
    cancellationReason: string;
  }>,
  { id?: string; teamId?: string; status?: SubscriptionStatus }
> {
  constructor(prisma: PrismaClient) {
    super(prisma, 'teamSubscription');
  }

  async findActiveByTeamId(teamId: string) {
    const cacheKey = buildCacheKey('subscription', 'active', teamId);
    return globalCache.getOrSet(
      cacheKey,
      () => this.prisma.teamSubscription.findFirst({
        where: {
          teamId,
          status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.PENDING] },
        },
        include: {
          plan: true,
        },
        orderBy: {
          createdAt: 'desc',
        },
      }),
      { ttlMs: SHORT_TTL_MS }
    );
  }

  async getActiveByTeamIdOrThrow(teamId: string) {
    const subscription = await this.findActiveByTeamId(teamId);
    if (!subscription) {
      throw new NotFoundError('No active subscription found for team', { teamId });
    }
    return subscription;
  }

  async createSubscription(
    teamId: string,
    planId: string,
    options?: {
      startDate?: Date;
      trialDays?: number;
      limitOverrides?: Partial<UsageLimits>;
    }
  ) {
    const plan = await this.prisma.subscriptionPlan.findUnique({
      where: { id: planId },
    });

    if (!plan) {
      throw new NotFoundError('Subscription plan not found', { planId });
    }

    if (!plan.isActive) {
      throw new ValidationError('Subscription plan is not active', { planId });
    }

    const existingActive = await this.findActiveByTeamId(teamId);
    if (existingActive) {
      throw new ConflictError('Team already has an active subscription', {
        existingSubscriptionId: existingActive.id,
      });
    }

    const startDate = options?.startDate || new Date();
    const nextBillingDate = calculateNextBillingDate(startDate, plan.billingCycle);
    const endDate = plan.billingCycle === BillingCycle.MONTHLY ? null : calculatePeriodEnd(startDate, plan.billingCycle);

    const trialEndDate = options?.trialDays
      ? new Date(startDate.getTime() + options.trialDays * 24 * 60 * 60 * 1000)
      : null;

    const subscription = await this.create({
      teamId,
      planId,
      status: SubscriptionStatus.PENDING,
      startDate,
      endDate,
      nextBillingDate,
      trialEndDate,
      ...(options?.limitOverrides || {}),
    });

    cacheInvalidator.invalidateSubscription(teamId, subscription.id);

    return this.prisma.teamSubscription.findUnique({
      where: { id: subscription.id },
      include: { plan: true },
    });
  }

  async activateSubscription(subscriptionId: string) {
    const subscription = await this.prisma.teamSubscription.findUnique({
      where: { id: subscriptionId },
      include: { plan: true },
    });

    if (!subscription) {
      throw new NotFoundError('Subscription not found', { subscriptionId });
    }

    if (subscription.status === SubscriptionStatus.ACTIVE) {
      return subscription;
    }

    validateSubscriptionTransition(subscription.status, SubscriptionStatus.ACTIVE);

    const updated = await this.prisma.teamSubscription.update({
      where: { id: subscriptionId },
      data: {
        status: SubscriptionStatus.ACTIVE,
      },
      include: { plan: true },
    });

    cacheInvalidator.invalidateSubscription(subscription.teamId, subscriptionId);

    return updated;
  }

  async suspendSubscription(
    subscriptionId: string,
    reason?: string
  ) {
    const subscription = await this.prisma.teamSubscription.findUnique({
      where: { id: subscriptionId },
    });

    if (!subscription) {
      throw new NotFoundError('Subscription not found', { subscriptionId });
    }

    if (subscription.status === SubscriptionStatus.SUSPENDED) {
      return this.prisma.teamSubscription.findUnique({
        where: { id: subscriptionId },
        include: { plan: true },
      });
    }

    validateSubscriptionTransition(subscription.status, SubscriptionStatus.SUSPENDED);

    const updated = await this.prisma.teamSubscription.update({
      where: { id: subscriptionId },
      data: {
        status: SubscriptionStatus.SUSPENDED,
        cancellationReason: reason || 'Suspended',
      },
      include: { plan: true },
    });

    cacheInvalidator.invalidateSubscription(subscription.teamId, subscriptionId);

    return updated;
  }

  async cancelSubscription(
    subscriptionId: string,
    reason?: string,
    immediate: boolean = false
  ) {
    const subscription = await this.prisma.teamSubscription.findUnique({
      where: { id: subscriptionId },
      include: { plan: true },
    });

    if (!subscription) {
      throw new NotFoundError('Subscription not found', { subscriptionId });
    }

    if (
      subscription.status === SubscriptionStatus.CANCELLED ||
      subscription.status === SubscriptionStatus.EXPIRED
    ) {
      return subscription;
    }

    const now = new Date();
    const cancelledAt = now;

    if (immediate) {
      validateSubscriptionTransition(subscription.status, SubscriptionStatus.CANCELLED);
      
      const updated = await this.prisma.teamSubscription.update({
        where: { id: subscriptionId },
        data: {
          status: SubscriptionStatus.CANCELLED,
          endDate: now,
          cancelledAt,
          cancellationReason: reason,
        },
        include: { plan: true },
      });

      cacheInvalidator.invalidateSubscription(subscription.teamId, subscriptionId);
      return updated;
    }

    const endDate = subscription.nextBillingDate || calculatePeriodEnd(subscription.startDate, subscription.plan.billingCycle);

    const updated = await this.prisma.teamSubscription.update({
      where: { id: subscriptionId },
      data: {
        endDate,
        cancelledAt,
        cancellationReason: reason,
      },
      include: { plan: true },
    });

    cacheInvalidator.invalidateSubscription(subscription.teamId, subscriptionId);
    return updated;
  }

  async getUsageLimits(subscription: {
    plan: { apiCallLimit?: number; storageLimit?: number; bandwidthLimit?: number; computeLimit?: number };
    apiCallLimit?: number;
    storageLimit?: number;
    bandwidthLimit?: number;
    computeLimit?: number;
  }): Promise<UsageLimits> {
    const planLimits = limitsService.extractLimits({
      apiCallLimit: subscription.plan.apiCallLimit,
      storageLimit: subscription.plan.storageLimit,
      bandwidthLimit: subscription.plan.bandwidthLimit,
      computeLimit: subscription.plan.computeLimit,
    });

    const subscriptionOverrides: Partial<UsageLimits> = {
      apiCall: subscription.apiCallLimit,
      storage: subscription.storageLimit,
      bandwidth: subscription.bandwidthLimit,
      compute: subscription.computeLimit,
    };

    return mergeLimits(planLimits, subscriptionOverrides);
  }

  async checkSubscriptionStatus(teamId: string): Promise<{
    active: boolean;
    status?: SubscriptionStatus;
    subscriptionId?: string;
    planId?: string;
    endDate?: Date;
    trialEndDate?: Date;
  }> {
    const cacheKey = buildCacheKey('subscription', 'status', teamId);
    
    const cached = globalCache.get<{
      active: boolean;
      status?: SubscriptionStatus;
      subscriptionId?: string;
      planId?: string;
      endDate?: Date;
      trialEndDate?: Date;
    }>(cacheKey);
    
    if (cached !== null) {
      return cached;
    }

    const subscription = await this.findActiveByTeamId(teamId);

    if (!subscription) {
      const result = { active: false };
      globalCache.set(cacheKey, result, { ttlMs: SHORT_TTL_MS });
      return result;
    }

    const now = new Date();

    if (subscription.status === SubscriptionStatus.CANCELLED || subscription.status === SubscriptionStatus.EXPIRED) {
      const result = { active: false, status: subscription.status, subscriptionId: subscription.id };
      globalCache.set(cacheKey, result, { ttlMs: SHORT_TTL_MS });
      return result;
    }

    if (subscription.endDate && now > subscription.endDate) {
      const result = { active: false, status: SubscriptionStatus.EXPIRED, subscriptionId: subscription.id };
      globalCache.set(cacheKey, result, { ttlMs: SHORT_TTL_MS });
      return result;
    }

    if (subscription.trialEndDate && now > subscription.trialEndDate) {
      const result = { active: false, status: SubscriptionStatus.EXPIRED, subscriptionId: subscription.id };
      globalCache.set(cacheKey, result, { ttlMs: SHORT_TTL_MS });
      return result;
    }

    const result = {
      active: subscription.status === SubscriptionStatus.ACTIVE,
      status: subscription.status,
      subscriptionId: subscription.id,
      planId: subscription.planId,
      endDate: subscription.endDate || undefined,
      trialEndDate: subscription.trialEndDate || undefined,
    };

    globalCache.set(cacheKey, result, { ttlMs: SHORT_TTL_MS });
    return result;
  }
}
