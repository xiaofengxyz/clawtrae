import { prisma } from './prisma';
import { UsageCap, UsageMetric } from '@prisma/client';

export interface CreateUsageCapInput {
  teamId: string;
  planId?: string;
  metric: UsageMetric;
  softLimit: number;
  hardLimit: number;
  isPlanDefault?: boolean;
  effectiveStart?: Date;
  effectiveEnd?: Date;
}

export interface UpdateUsageCapInput {
  softLimit?: number;
  hardLimit?: number;
  effectiveEnd?: Date;
}

export interface CapCheckResult {
  metric: UsageMetric;
  currentUsage: number;
  softLimit: number;
  hardLimit: number;
  isAtSoftLimit: boolean;
  isOverSoftLimit: boolean;
  isAtHardLimit: boolean;
  isOverHardLimit: boolean;
  softLimitPercentage: number;
  hardLimitPercentage: number;
  remainingSoft: number;
  remainingHard: number;
}

export async function getTeamUsageCaps(
  teamId: string,
  options?: {
    metric?: UsageMetric;
    isActive?: boolean;
  }
): Promise<UsageCap[]> {
  return prisma.usageCap.findMany({
    where: {
      teamId,
      metric: options?.metric,
      isActive: options?.isActive,
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function getActiveUsageCap(
  teamId: string,
  metric: UsageMetric
): Promise<UsageCap | null> {
  const now = new Date();
  return prisma.usageCap.findFirst({
    where: {
      teamId,
      metric,
      isActive: true,
      effectiveStart: {
        lte: now,
      },
      OR: [
        { effectiveEnd: null },
        { effectiveEnd: { gte: now } },
      ],
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function createUsageCap(
  input: CreateUsageCapInput
): Promise<UsageCap> {
  const now = new Date();

  const existingCap = await prisma.usageCap.findFirst({
    where: {
      teamId: input.teamId,
      metric: input.metric,
      isActive: true,
    },
  });

  if (existingCap) {
    await prisma.usageCap.update({
      where: { id: existingCap.id },
      data: {
        isActive: false,
        effectiveEnd: now,
        updatedAt: now,
      },
    });
  }

  return prisma.usageCap.create({
    data: {
      teamId: input.teamId,
      planId: input.planId,
      metric: input.metric,
      softLimit: input.softLimit,
      hardLimit: input.hardLimit,
      isPlanDefault: input.isPlanDefault || false,
      effectiveStart: input.effectiveStart || now,
      effectiveEnd: input.effectiveEnd,
      isActive: true,
    },
  });
}

export async function updateUsageCap(
  capId: string,
  input: UpdateUsageCapInput
): Promise<UsageCap> {
  const now = new Date();
  return prisma.usageCap.update({
    where: { id: capId },
    data: {
      softLimit: input.softLimit,
      hardLimit: input.hardLimit,
      effectiveEnd: input.effectiveEnd,
      updatedAt: now,
    },
  });
}

export async function deactivateUsageCap(
  capId: string
): Promise<UsageCap> {
  const now = new Date();
  return prisma.usageCap.update({
    where: { id: capId },
    data: {
      isActive: false,
      effectiveEnd: now,
      updatedAt: now,
    },
  });
}

export async function checkUsageAgainstCap(
  teamId: string,
  metric: UsageMetric,
  currentUsage: number
): Promise<CapCheckResult | null> {
  const cap = await getActiveUsageCap(teamId, metric);

  if (!cap) {
    return null;
  }

  const softLimit = cap.softLimit.toNumber();
  const hardLimit = cap.hardLimit.toNumber();

  return {
    metric,
    currentUsage,
    softLimit,
    hardLimit,
    isAtSoftLimit: currentUsage === softLimit,
    isOverSoftLimit: currentUsage > softLimit,
    isAtHardLimit: currentUsage === hardLimit,
    isOverHardLimit: currentUsage > hardLimit,
    softLimitPercentage: (currentUsage / softLimit) * 100,
    hardLimitPercentage: (currentUsage / hardLimit) * 100,
    remainingSoft: Math.max(0, softLimit - currentUsage),
    remainingHard: Math.max(0, hardLimit - currentUsage),
  };
}

export async function checkAllCapsForTeam(
  teamId: string,
  usageByMetric: Map<UsageMetric, number>
): Promise<Map<UsageMetric, CapCheckResult>> {
  const activeCaps = await prisma.usageCap.findMany({
    where: {
      teamId,
      isActive: true,
    },
  });

  const results = new Map<UsageMetric, CapCheckResult>();

  for (const cap of activeCaps) {
    const currentUsage = usageByMetric.get(cap.metric) || 0;
    const checkResult = await checkUsageAgainstCap(teamId, cap.metric, currentUsage);
    if (checkResult) {
      results.set(cap.metric, checkResult);
    }
  }

  return results;
}

export async function canConsume(
  teamId: string,
  metric: UsageMetric,
  requestedAmount: number,
  currentUsage: number
): Promise<{
  allowed: boolean;
  reason?: string;
  checkResult: CapCheckResult | null;
}> {
  const cap = await getActiveUsageCap(teamId, metric);

  if (!cap) {
    return {
      allowed: true,
      checkResult: null,
    };
  }

  const projectedUsage = currentUsage + requestedAmount;
  const hardLimit = cap.hardLimit.toNumber();

  if (projectedUsage > hardLimit) {
    const checkResult = await checkUsageAgainstCap(teamId, metric, projectedUsage);
    return {
      allowed: false,
      reason: `Hard limit exceeded: Requested ${requestedAmount} would bring total to ${projectedUsage}, exceeding hard limit of ${hardLimit}`,
      checkResult,
    };
  }

  const checkResult = await checkUsageAgainstCap(teamId, metric, currentUsage);
  return {
    allowed: true,
    checkResult,
  };
}

export async function getCapSummaryForTeam(
  teamId: string,
  usageByMetric: Map<UsageMetric, number>
): Promise<{
  metric: UsageMetric;
  softLimit: number;
  hardLimit: number;
  currentUsage: number;
  softLimitPercentage: number;
  hardLimitPercentage: number;
  status: 'normal' | 'warning' | 'critical' | 'exceeded';
}[]> {
  const activeCaps = await prisma.usageCap.findMany({
    where: {
      teamId,
      isActive: true,
    },
  });

  const summary = [];

  for (const cap of activeCaps) {
    const currentUsage = usageByMetric.get(cap.metric) || 0;
    const softLimit = cap.softLimit.toNumber();
    const hardLimit = cap.hardLimit.toNumber();
    
    const softPercentage = (currentUsage / softLimit) * 100;
    const hardPercentage = (currentUsage / hardLimit) * 100;
    
    let status: 'normal' | 'warning' | 'critical' | 'exceeded' = 'normal';
    if (currentUsage > hardLimit) {
      status = 'exceeded';
    } else if (currentUsage > softLimit) {
      status = 'critical';
    } else if (softPercentage >= 80) {
      status = 'warning';
    }

    summary.push({
      metric: cap.metric,
      softLimit,
      hardLimit,
      currentUsage,
      softLimitPercentage: softPercentage,
      hardLimitPercentage: hardPercentage,
      status,
    });
  }

  return summary;
}

export async function copyPlanCapsToTeam(
  teamId: string,
  planId: string,
  existingPlanCaps: { metric: UsageMetric; softLimit: number; hardLimit: number }[]
): Promise<UsageCap[]> {
  const createdCaps: UsageCap[] = [];

  for (const capDef of existingPlanCaps) {
    const cap = await createUsageCap({
      teamId,
      planId,
      metric: capDef.metric,
      softLimit: capDef.softLimit,
      hardLimit: capDef.hardLimit,
      isPlanDefault: true,
    });
    createdCaps.push(cap);
  }

  return createdCaps;
}
