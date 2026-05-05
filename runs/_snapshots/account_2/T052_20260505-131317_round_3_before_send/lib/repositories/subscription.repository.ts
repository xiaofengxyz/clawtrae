import { PrismaClient, SubscriptionPlan, TeamSubscription, SubscriptionStatus, BillingCycle } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { BaseRepository } from './base.repository';
import { NotFoundError, ConflictError, SubscriptionError, ValidationError } from '../errors';
import { UsageLimits } from '../types';
import { calculateNextBillingDate, calculatePeriodEnd, mergeLimits } from '../utils';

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
    return this.findOne({ slug });
  }

  async findActiveBySlug(slug: string): Promise<SubscriptionPlan | null> {
    return this.findOne({ slug, isActive: true });
  }

  async listActive(): Promise<SubscriptionPlan[]> {
    return this.findMany({ isActive: true }, { orderBy: { basePrice: 'asc' } });
  }

  async getLimits(planId: string): Promise<UsageLimits> {
    const plan = await this.findByIdOrThrow(planId);
    return {
      apiCall: plan.apiCallLimit,
      storage: plan.storageLimit,
      bandwidth: plan.bandwidthLimit,
      compute: plan.computeLimit,
    };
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
    const subscription = await this.prisma.teamSubscription.findFirst({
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
    });
    return subscription;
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

    if (subscription.status !== SubscriptionStatus.PENDING) {
      throw new SubscriptionError(
        `Cannot activate subscription in ${subscription.status} status`,
        subscription.status
      );
    }

    return this.prisma.teamSubscription.update({
      where: { id: subscriptionId },
      data: {
        status: SubscriptionStatus.ACTIVE,
      },
      include: { plan: true },
    });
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

    if (subscription.status !== SubscriptionStatus.ACTIVE) {
      throw new SubscriptionError(
        `Cannot suspend subscription in ${subscription.status} status`,
        subscription.status
      );
    }

    return this.prisma.teamSubscription.update({
      where: { id: subscriptionId },
      data: {
        status: SubscriptionStatus.SUSPENDED,
        cancellationReason: reason || 'Suspended',
      },
      include: { plan: true },
    });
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
      return this.prisma.teamSubscription.update({
        where: { id: subscriptionId },
        data: {
          status: SubscriptionStatus.CANCELLED,
          endDate: now,
          cancelledAt,
          cancellationReason: reason,
        },
        include: { plan: true },
      });
    }

    const endDate = subscription.nextBillingDate || calculatePeriodEnd(subscription.startDate, subscription.plan.billingCycle);

    return this.prisma.teamSubscription.update({
      where: { id: subscriptionId },
      data: {
        endDate,
        cancelledAt,
        cancellationReason: reason,
      },
      include: { plan: true },
    });
  }

  async getUsageLimits(subscription: {
    plan: { apiCallLimit?: number; storageLimit?: number; bandwidthLimit?: number; computeLimit?: number };
    apiCallLimit?: number;
    storageLimit?: number;
    bandwidthLimit?: number;
    computeLimit?: number;
  }): Promise<UsageLimits> {
    const planLimits: UsageLimits = {
      apiCall: subscription.plan.apiCallLimit,
      storage: subscription.plan.storageLimit,
      bandwidth: subscription.plan.bandwidthLimit,
      compute: subscription.plan.computeLimit,
    };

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
    const subscription = await this.findActiveByTeamId(teamId);

    if (!subscription) {
      return { active: false };
    }

    const now = new Date();

    if (subscription.status === SubscriptionStatus.CANCELLED || subscription.status === SubscriptionStatus.EXPIRED) {
      return { active: false, status: subscription.status, subscriptionId: subscription.id };
    }

    if (subscription.endDate && now > subscription.endDate) {
      return { active: false, status: SubscriptionStatus.EXPIRED, subscriptionId: subscription.id };
    }

    if (subscription.trialEndDate && now > subscription.trialEndDate) {
      return { active: false, status: SubscriptionStatus.EXPIRED, subscriptionId: subscription.id };
    }

    return {
      active: subscription.status === SubscriptionStatus.ACTIVE,
      status: subscription.status,
      subscriptionId: subscription.id,
      planId: subscription.planId,
      endDate: subscription.endDate || undefined,
      trialEndDate: subscription.trialEndDate || undefined,
    };
  }
}
