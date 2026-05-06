import { NextRequest, NextResponse } from 'next/server';
import { recordUsage, recordUsageBatch, getTeamUsage, getAggregatedUsage, getDailyUsage, getUsageMetricsSummary, type RecordUsageInput } from '@/lib/usage';
import { UsageMetric } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

const CACHE_CONTROL = 'no-store, must-revalidate, max-age=0';

async function validateTeamId(teamId: string): Promise<boolean> {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: { id: true },
  });
  return team !== null;
}

function jsonResponse(data: unknown, init?: ResponseInit): NextResponse {
  const response = NextResponse.json(data, init);
  response.headers.set('Cache-Control', CACHE_CONTROL);
  return response;
}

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
      return jsonResponse(
        { error: 'teamId query parameter is required' },
        { status: 400 }
      );
    }

    if (!(await validateTeamId(teamId))) {
      return jsonResponse({ error: 'Invalid teamId' }, { status: 400 });
    }

    const from = fromStr ? new Date(fromStr) : undefined;
    const to = toStr ? new Date(toStr) : undefined;
    const limit = limitStr ? parseInt(limitStr, 10) : undefined;
    const metric = metricStr as UsageMetric | undefined;

    if (action === 'aggregated' && from && to) {
      const aggregations = await getAggregatedUsage(teamId, from, to, metric);
      return jsonResponse({ aggregations });
    }

    if (action === 'daily' && metric && from && to) {
      const dailyUsage = await getDailyUsage(teamId, metric, from, to);
      return jsonResponse({ dailyUsage });
    }

    if (action === 'summary' && from && to) {
      const summary = await getUsageMetricsSummary(teamId, from, to);
      return jsonResponse({ summary });
    }

    const events = await getTeamUsage(teamId, {
      metric,
      from,
      to,
      limit,
    });

    return jsonResponse({ events });
  } catch (error) {
    return jsonResponse(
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
      return jsonResponse({ success: true, recordedCount: count }, { status: 201 });
    }

    if (!teamId || !metric || value === undefined) {
      return jsonResponse(
        { error: 'teamId, metric, and value are required' },
        { status: 400 }
      );
    }

    if (!(await validateTeamId(teamId))) {
      return jsonResponse({ error: 'Invalid teamId' }, { status: 400 });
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
    return jsonResponse({ event }, { status: 201 });
  } catch (error) {
    return jsonResponse(
      { error: 'Failed to record usage', message: (error as Error).message },
      { status: 500 }
    );
  }
}
