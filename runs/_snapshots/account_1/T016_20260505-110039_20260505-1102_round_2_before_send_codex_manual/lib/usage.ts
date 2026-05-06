import { prisma } from './prisma';
import { UsageEvent, UsageMetric } from '@prisma/client';

export interface RecordUsageInput {
  teamId: string;
  metric: UsageMetric;
  value: number;
  unit?: string;
  timestamp?: Date;
  source?: string;
  metadata?: Record<string, unknown>;
}

export interface UsageAggregation {
  metric: UsageMetric;
  total: number;
  count: number;
  firstTimestamp: Date;
  lastTimestamp: Date;
}

export async function recordUsage(input: RecordUsageInput): Promise<UsageEvent> {
  return prisma.usageEvent.create({
    data: {
      teamId: input.teamId,
      metric: input.metric,
      value: input.value,
      unit: input.unit || 'unit',
      timestamp: input.timestamp || new Date(),
      source: input.source,
      metadata: input.metadata || {},
    },
  });
}

export async function recordUsageBatch(inputs: RecordUsageInput[]): Promise<number> {
  if (inputs.length === 0) return 0;

  const now = new Date();
  const result = await prisma.usageEvent.createMany({
    data: inputs.map(input => ({
      teamId: input.teamId,
      metric: input.metric,
      value: input.value,
      unit: input.unit || 'unit',
      timestamp: input.timestamp || now,
      source: input.source,
      metadata: input.metadata || {},
    })),
  });

  return result.count;
}

export async function getTeamUsage(
  teamId: string,
  options?: {
    metric?: UsageMetric;
    from?: Date;
    to?: Date;
    limit?: number;
  }
): Promise<UsageEvent[]> {
  return prisma.usageEvent.findMany({
    where: {
      teamId,
      metric: options?.metric,
      timestamp: {
        gte: options?.from,
        lte: options?.to,
      },
    },
    orderBy: { timestamp: 'desc' },
    take: options?.limit || 100,
  });
}

export async function getAggregatedUsage(
  teamId: string,
  from: Date,
  to: Date,
  metric?: UsageMetric
): Promise<UsageAggregation[]> {
  const events = await prisma.usageEvent.findMany({
    where: {
      teamId,
      metric,
      timestamp: {
        gte: from,
        lte: to,
      },
    },
    orderBy: { timestamp: 'asc' },
  });

  const grouped = new Map<UsageMetric, UsageAggregation>();

  for (const event of events) {
    const existing = grouped.get(event.metric);
    if (existing) {
      existing.total += event.value.toNumber();
      existing.count += 1;
      existing.lastTimestamp = event.timestamp;
    } else {
      grouped.set(event.metric, {
        metric: event.metric,
        total: event.value.toNumber(),
        count: 1,
        firstTimestamp: event.timestamp,
        lastTimestamp: event.timestamp,
      });
    }
  }

  return Array.from(grouped.values());
}

export async function getCurrentPeriodUsage(
  teamId: string,
  periodStart: Date,
  periodEnd: Date,
  metric?: UsageMetric
): Promise<Map<UsageMetric, number>> {
  const aggregations = await getAggregatedUsage(teamId, periodStart, periodEnd, metric);
  const result = new Map<UsageMetric, number>();

  for (const agg of aggregations) {
    result.set(agg.metric, agg.total);
  }

  return result;
}

export async function getDailyUsage(
  teamId: string,
  metric: UsageMetric,
  from: Date,
  to: Date
): Promise<{ date: string; value: number }[]> {
  const events = await prisma.usageEvent.findMany({
    where: {
      teamId,
      metric,
      timestamp: {
        gte: from,
        lte: to,
      },
    },
    orderBy: { timestamp: 'asc' },
  });

  const dailyMap = new Map<string, number>();

  for (const event of events) {
    const dateKey = event.timestamp.toISOString().split('T')[0];
    const current = dailyMap.get(dateKey) || 0;
    dailyMap.set(dateKey, current + event.value.toNumber());
  }

  return Array.from(dailyMap.entries())
    .map(([date, value]) => ({ date, value }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export async function getLatestUsage(
  teamId: string,
  metric: UsageMetric,
  limit: number = 10
): Promise<UsageEvent[]> {
  return prisma.usageEvent.findMany({
    where: {
      teamId,
      metric,
    },
    orderBy: { timestamp: 'desc' },
    take: limit,
  });
}

export async function pruneOldUsage(
  before: Date
): Promise<number> {
  const result = await prisma.usageEvent.deleteMany({
    where: {
      timestamp: {
        lt: before,
      },
    },
  });
  return result.count;
}

export async function getUsageMetricsSummary(
  teamId: string,
  from: Date,
  to: Date
): Promise<{
  metrics: {
    metric: UsageMetric;
    total: number;
    unit: string;
    eventCount: number;
  }[];
  totalEvents: number;
  dateRange: { from: Date; to: Date };
}> {
  const events = await prisma.usageEvent.findMany({
    where: {
      teamId,
      timestamp: {
        gte: from,
        lte: to,
      },
    },
    orderBy: { timestamp: 'asc' },
  });

  const metricMap = new Map<UsageMetric, {
    total: number;
    unit: string;
    count: number;
  }>();

  for (const event of events) {
    const existing = metricMap.get(event.metric);
    if (existing) {
      existing.total += event.value.toNumber();
      existing.count += 1;
    } else {
      metricMap.set(event.metric, {
        total: event.value.toNumber(),
        unit: event.unit,
        count: 1,
      });
    }
  }

  return {
    metrics: Array.from(metricMap.entries()).map(([metric, data]) => ({
      metric,
      total: data.total,
      unit: data.unit,
      eventCount: data.count,
    })),
    totalEvents: events.length,
    dateRange: { from, to },
  };
}
