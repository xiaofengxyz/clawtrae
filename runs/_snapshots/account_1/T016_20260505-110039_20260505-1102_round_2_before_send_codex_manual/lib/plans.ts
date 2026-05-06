import { prisma } from './prisma';
import { Plan, Subscription, PlanInterval, SubscriptionStatus } from '@prisma/client';

export interface CreatePlanInput {
  name: string;
  description?: string;
  slug: string;
  price: number;
  currency?: string;
  interval?: PlanInterval;
  intervalCount?: number;
  isPublic?: boolean;
  features?: string[];
  metadata?: Record<string, unknown>;
}

export interface UpdatePlanInput {
  name?: string;
  description?: string;
  price?: number;
  isPublic?: boolean;
  isActive?: boolean;
  features?: string[];
  metadata?: Record<string, unknown>;
}

export interface CreateSubscriptionInput {
  teamId: string;
  planId: string;
  quantity?: number;
  trialDays?: number;
  metadata?: Record<string, unknown>;
}

export async function listPlans(options?: {
  isActive?: boolean;
  isPublic?: boolean;
}): Promise<Plan[]> {
  return prisma.plan.findMany({
    where: {
      isActive: options?.isActive,
      isPublic: options?.isPublic,
    },
    orderBy: { price: 'asc' },
  });
}

export async function getPlanById(id: string): Promise<Plan | null> {
  return prisma.plan.findUnique({ where: { id } });
}

export async function getPlanBySlug(slug: string): Promise<Plan | null> {
  return prisma.plan.findUnique({ where: { slug } });
}

export async function createPlan(input: CreatePlanInput): Promise<Plan> {
  return prisma.plan.create({
    data: {
      name: input.name,
      description: input.description,
      slug: input.slug.toLowerCase(),
      price: input.price,
      currency: input.currency || 'CNY',
      interval: input.interval || 'MONTH',
      intervalCount: input.intervalCount || 1,
      isPublic: input.isPublic || false,
      features: input.features || [],
      metadata: input.metadata || {},
    },
  });
}

export async function updatePlan(id: string, input: UpdatePlanInput): Promise<Plan> {
  return prisma.plan.update({
    where: { id },
    data: {
      ...input,
      features: input.features,
      metadata: input.metadata,
      updatedAt: new Date(),
    },
  });
}

export async function deactivatePlan(id: string): Promise<Plan> {
  return prisma.plan.update({
    where: { id },
    data: {
      isActive: false,
      updatedAt: new Date(),
    },
  });
}

export async function getActiveSubscription(teamId: string): Promise<Subscription & { plan: Plan } | null> {
  return prisma.subscription.findFirst({
    where: {
      teamId,
      status: {
        in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING, SubscriptionStatus.PAST_DUE],
      },
    },
    include: { plan: true },
    orderBy: { createdAt: 'desc' },
  });
}

export async function getSubscriptionsByTeam(
  teamId: string,
  options?: { status?: SubscriptionStatus[] }
): Promise<(Subscription & { plan: Plan })[]> {
  return prisma.subscription.findMany({
    where: {
      teamId,
      status: options?.status ? { in: options.status } : undefined,
    },
    include: { plan: true },
    orderBy: { createdAt: 'desc' },
  });
}

export async function createSubscription(input: CreateSubscriptionInput): Promise<Subscription & { plan: Plan }> {
  const now = new Date();
  let currentPeriodStart: Date | undefined;
  let currentPeriodEnd: Date | undefined;
  let trialStart: Date | undefined;
  let trialEnd: Date | undefined;
  let status = SubscriptionStatus.INCOMPLETE;

  if (input.trialDays && input.trialDays > 0) {
    trialStart = now;
    trialEnd = new Date(now.getTime() + input.trialDays * 24 * 60 * 60 * 1000);
    status = SubscriptionStatus.TRIALING;
    currentPeriodStart = trialStart;
    currentPeriodEnd = trialEnd;
  }

  const subscription = await prisma.subscription.create({
    data: {
      teamId: input.teamId,
      planId: input.planId,
      quantity: input.quantity || 1,
      status,
      currentPeriodStart,
      currentPeriodEnd,
      trialStart,
      trialEnd,
      metadata: input.metadata || {},
    },
    include: { plan: true },
  });

  return subscription;
}

export async function activateSubscription(
  subscriptionId: string
): Promise<Subscription & { plan: Plan }> {
  const subscription = await prisma.subscription.findUnique({
    where: { id: subscriptionId },
    include: { plan: true },
  });

  if (!subscription) {
    throw new Error('Subscription not found');
  }

  const now = new Date();
  let currentPeriodEnd: Date;

  if (subscription.plan.interval === PlanInterval.MONTH) {
    currentPeriodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  } else {
    currentPeriodEnd = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
  }

  return prisma.subscription.update({
    where: { id: subscriptionId },
    data: {
      status: SubscriptionStatus.ACTIVE,
      currentPeriodStart: now,
      currentPeriodEnd,
      startedAt: now,
      updatedAt: now,
    },
    include: { plan: true },
  });
}

export async function cancelSubscription(
  subscriptionId: string,
  atPeriodEnd: boolean = true
): Promise<Subscription & { plan: Plan }> {
  const now = new Date();

  if (atPeriodEnd) {
    return prisma.subscription.update({
      where: { id: subscriptionId },
      data: {
        cancelAtPeriodEnd: true,
        updatedAt: now,
      },
      include: { plan: true },
    });
  }

  return prisma.subscription.update({
    where: { id: subscriptionId },
    data: {
      status: SubscriptionStatus.CANCELED,
      canceledAt: now,
      endedAt: now,
      updatedAt: now,
    },
    include: { plan: true },
  });
}

export async function updateSubscriptionQuantity(
  subscriptionId: string,
  quantity: number
): Promise<Subscription & { plan: Plan }> {
  if (quantity < 1) {
    throw new Error('Quantity must be at least 1');
  }

  return prisma.subscription.update({
    where: { id: subscriptionId },
    data: {
      quantity,
      updatedAt: new Date(),
    },
    include: { plan: true },
  });
}

export async function getPlanWithSubscriptions(planId: string): Promise<(Plan & {
  _count: { subscriptions: number };
}) | null> {
  return prisma.plan.findUnique({
    where: { id: planId },
    include: {
      _count: {
        select: { subscriptions: { where: { status: SubscriptionStatus.ACTIVE } } },
      },
    },
  });
}
