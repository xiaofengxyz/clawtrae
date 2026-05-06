import { NextRequest, NextResponse } from 'next/server';
import { recordUsage, recordUsageBatch, getTeamUsage, getAggregatedUsage, getDailyUsage, getUsageMetricsSummary, type RecordUsageInput } from '@/lib/usage';
import { UsageMetric } from '@prisma/client';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const teamId = searchParams.get('teamId');
    const metricStr = searchParams.get('metric');
    const fromStr = searchParams.get('from');
    const toStr = searchParams.get('to');
    const limitStr = searchParams.get('limit');
    const action = searchParams.get('action');

    if (!teamId) {
      return NextResponse.json(
        { error: 'teamId query parameter is required' },
        { status: 400 }
      );
    }

    const from = fromStr ? new Date(fromStr) : undefined;
    const to = toStr ? new Date(toStr) : undefined;
    const limit = limitStr ? parseInt(limitStr, 10) : undefined;
    const metric = metricStr as UsageMetric | undefined;

    if (action === 'aggregated' && from && to) {
      const aggregations = await getAggregatedUsage(teamId, from, to, metric);
      return NextResponse.json({ aggregations });
    }

    if (action === 'daily' && metric && from && to) {
      const dailyUsage = await getDailyUsage(teamId, metric, from, to);
      return NextResponse.json({ dailyUsage });
    }

    if (action === 'summary' && from && to) {
      const summary = await getUsageMetricsSummary(teamId, from, to);
      return NextResponse.json({ summary });
    }

    const events = await getTeamUsage(teamId, {
      metric,
      from,
      to,
      limit,
    });

    return NextResponse.json({ events });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch usage', message: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { events, teamId, metric, value, unit, timestamp, source, metadata } = body;

    if (events && Array.isArray(events)) {
      const count = await recordUsageBatch(events as RecordUsageInput[]);
      return NextResponse.json({ success: true, recordedCount: count }, { status: 201 });
    }

    if (!teamId || !metric || value === undefined) {
      return NextResponse.json(
        { error: 'teamId, metric, and value are required' },
        { status: 400 }
      );
    }

    const input: RecordUsageInput = {
      teamId,
      metric: metric as UsageMetric,
      value: Number(value),
      unit,
      timestamp: timestamp ? new Date(timestamp) : undefined,
      source,
      metadata,
    };

    const event = await recordUsage(input);
    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to record usage', message: (error as Error).message },
      { status: 500 }
    );
  }
}
