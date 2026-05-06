import { prisma } from './prisma';
import { UsageMetric, Plan, Subscription } from '@prisma/client';

export interface MetricPricing {
  metric: UsageMetric;
  unitPrice: number;
  freeUnits: number;
  overagePrice?: number;
  tieredPricing?: {
    upTo: number;
    price: number;
  }[];
}

export interface EstimatedLineItem {
  description: string;
  metric?: UsageMetric;
  currentUsage: number;
  projectedUsage: number;
  unitPrice: number;
  currentAmount: number;
  projectedAmount: number;
  freeUnits: number;
  overageAmount: number;
  overageProjected: number;
}

export interface BillEstimation {
  teamId: string;
  periodStart: Date;
  periodEnd: Date;
  subscriptionBaseAmount: number;
  usageBasedAmount: number;
  currentTotal: number;
  projectedTotal: number;
  lineItems: EstimatedLineItem[];
  daysRemaining: number;
  daysElapsed: number;
  burnRate: number;
  estimatedOverrun: number;
}

const DEFAULT_METRIC_PRICING: MetricPricing[] = [
  {
    metric: UsageMetric.API_CALLS,
    unitPrice: 0.001,
    freeUnits: 10000,
    overagePrice: 0.0015,
  },
  {
    metric: UsageMetric.STORAGE_GB,
    unitPrice: 0.05,
    freeUnits: 10,
  },
  {
    metric: UsageMetric.MEMORY_GB_HOURS,
    unitPrice: 0.0001,
    freeUnits: 0,
  },
  {
    metric: UsageMetric.ACTIVE_USERS,
    unitPrice: 10,
    freeUnits: 5,
  },
  {
    metric: UsageMetric.TOKENS,
    unitPrice: 0.00001,
    freeUnits: 1000000,
    overagePrice: 0.000015,
  },
];

export function getMetricPricing(plan?: Plan | null): MetricPricing[] {
  if (!plan || !plan.metadata) {
    return DEFAULT_METRIC_PRICING;
  }

  const metadata = plan.metadata as Record<string, unknown>;
  const pricing = metadata.metricPricing as MetricPricing[] | undefined;

  if (!pricing || !Array.isArray(pricing)) {
    return DEFAULT_METRIC_PRICING;
  }

  return pricing;
}

export async function estimateCurrentBill(
  teamId: string,
  subscription: Subscription & { plan: Plan }
): Promise<BillEstimation> {
  const now = new Date();
  const periodStart = subscription.currentPeriodStart || subscription.createdAt;
  const periodEnd = subscription.currentPeriodEnd || 
    new Date(periodStart.getTime() + 30 * 24 * 60 * 60 * 1000);

  const daysElapsed = Math.max(0, 
    (now.getTime() - periodStart.getTime()) / (1000 * 60 * 60 * 24)
  );
  const daysRemaining = Math.max(0,
    (periodEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
  );

  const events = await prisma.usageEvent.findMany({
    where: {
      teamId,
      timestamp: {
        gte: periodStart,
        lte: now,
      },
    },
    orderBy: { timestamp: 'asc' },
  });

  const usageByMetric = new Map<UsageMetric, number>();
  for (const event of events) {
    const current = usageByMetric.get(event.metric) || 0;
    usageByMetric.set(event.metric, current + event.value.toNumber());
  }

  const pricing = getMetricPricing(subscription.plan);
  const lineItems: EstimatedLineItem[] = [];
  let totalUsageBasedAmount = 0;
  let totalProjectedAmount = 0;

  for (const mp of pricing) {
    const currentUsage = usageByMetric.get(mp.metric) || 0;
    
    let projectedUsage = currentUsage;
    if (daysElapsed > 0 && daysRemaining > 0) {
      const averagePerDay = currentUsage / daysElapsed;
      projectedUsage = currentUsage + (averagePerDay * daysRemaining);
    }

    const freeUnits = mp.freeUnits;
    const billableUnits = Math.max(0, currentUsage - freeUnits);
    const projectedBillableUnits = Math.max(0, projectedUsage - freeUnits);

    let currentAmount = 0;
    let projectedAmount = 0;

    if (mp.tieredPricing && mp.tieredPricing.length > 0) {
      let remainingBillable = billableUnits;
      let remainingProjected = projectedBillableUnits;
      
      for (const tier of mp.tieredPricing) {
        const tierAmount = Math.min(remainingBillable, tier.upTo);
        currentAmount += tierAmount * tier.price;
        remainingBillable -= tierAmount;

        const tierProjectedAmount = Math.min(remainingProjected, tier.upTo);
        projectedAmount += tierProjectedAmount * tier.price;
        remainingProjected -= tierProjectedAmount;

        if (remainingBillable <= 0 && remainingProjected <= 0) break;
      }
    } else {
      currentAmount = billableUnits * mp.unitPrice;
      projectedAmount = projectedBillableUnits * mp.unitPrice;
    }

    const overagePrice = mp.overagePrice || mp.unitPrice;
    const overageUnits = Math.max(0, currentUsage - freeUnits);
    const overageAmount = overageUnits * (overagePrice - mp.unitPrice);
    const overageProjected = Math.max(0, projectedUsage - freeUnits) * (overagePrice - mp.unitPrice);

    lineItems.push({
      description: `${mp.metric} usage`,
      metric: mp.metric,
      currentUsage,
      projectedUsage,
      unitPrice: mp.unitPrice,
      currentAmount,
      projectedAmount,
      freeUnits,
      overageAmount,
      overageProjected,
    });

    totalUsageBasedAmount += currentAmount;
    totalProjectedAmount += projectedAmount;
  }

  const subscriptionBaseAmount = subscription.plan.price.toNumber() * subscription.quantity;
  const currentTotal = subscriptionBaseAmount + totalUsageBasedAmount;
  const projectedTotal = subscriptionBaseAmount + totalProjectedAmount;

  const burnRate = daysElapsed > 0 ? (currentTotal - subscriptionBaseAmount) / daysElapsed : 0;
  const estimatedOverrun = Math.max(0, projectedTotal - currentTotal);

  return {
    teamId,
    periodStart,
    periodEnd,
    subscriptionBaseAmount,
    usageBasedAmount: totalUsageBasedAmount,
    currentTotal,
    projectedTotal,
    lineItems,
    daysRemaining,
    daysElapsed,
    burnRate,
    estimatedOverrun,
  };
}

export async function getQuickEstimate(
  teamId: string,
  subscription: Subscription & { plan: Plan }
): Promise<{
  currentTotal: number;
  projectedTotal: number;
  daysRemaining: number;
  burnRate: number;
}> {
  const estimation = await estimateCurrentBill(teamId, subscription);
  return {
    currentTotal: estimation.currentTotal,
    projectedTotal: estimation.projectedTotal,
    daysRemaining: estimation.daysRemaining,
    burnRate: estimation.burnRate,
  };
}

export function calculateOverageCharge(
  currentUsage: number,
  includedUnits: number,
  overagePrice: number,
  tieredPricing?: { upTo: number; price: number }[]
): number {
  if (currentUsage <= includedUnits) {
    return 0;
  }

  const overageUnits = currentUsage - includedUnits;

  if (!tieredPricing || tieredPricing.length === 0) {
    return overageUnits * overagePrice;
  }

  let totalCharge = 0;
  let remainingUnits = overageUnits;

  for (const tier of tieredPricing) {
    const tierUnits = Math.min(remainingUnits, tier.upTo);
    totalCharge += tierUnits * tier.price;
    remainingUnits -= tierUnits;

    if (remainingUnits <= 0) break;
  }

  if (remainingUnits > 0) {
    const lastTier = tieredPricing[tieredPricing.length - 1];
    totalCharge += remainingUnits * lastTier.price;
  }

  return totalCharge;
}

export function estimateEndOfPeriodCost(
  currentCost: number,
  daysElapsed: number,
  daysRemaining: number
): number {
  if (daysElapsed <= 0) {
    return currentCost;
  }

  const averagePerDay = currentCost / daysElapsed;
  return currentCost + (averagePerDay * daysRemaining);
}
