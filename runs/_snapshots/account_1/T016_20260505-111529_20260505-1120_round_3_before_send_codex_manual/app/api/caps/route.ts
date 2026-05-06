import { NextRequest, NextResponse } from 'next/server';
import { getTeamUsageCaps, getActiveUsageCap, createUsageCap, updateUsageCap, deactivateUsageCap, checkUsageAgainstCap, canConsume, getCapSummaryForTeam, type CreateUsageCapInput, type UpdateUsageCapInput } from '@/lib/caps';
import { getCurrentPeriodUsage } from '@/lib/usage';
import { getActiveSubscription } from '@/lib/plans';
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
    const isActiveStr = searchParams.get('isActive');
    const action = searchParams.get('action');
    const currentUsageStr = searchParams.get('currentUsage');
    const requestedAmountStr = searchParams.get('requestedAmount');

    if (!teamId) {
      return jsonResponse(
        { error: 'teamId query parameter is required' },
        { status: 400 }
      );
    }

    if (!(await validateTeamId(teamId))) {
      return jsonResponse({ error: 'Invalid teamId' }, { status: 400 });
    }

    const metric = metricStr as UsageMetric | undefined;
    const isActive = isActiveStr === 'true' ? true : 
                     isActiveStr === 'false' ? false : undefined;

    if (action === 'check' && metric && currentUsageStr !== undefined) {
      const checkResult = await checkUsageAgainstCap(
        teamId,
        metric,
        Number(currentUsageStr)
      );
      return jsonResponse({ checkResult });
    }

    if (action === 'can_consume' && metric && requestedAmountStr !== undefined) {
      const currentUsage = Number(currentUsageStr || 0);
      const consumeResult = await canConsume(
        teamId,
        metric,
        Number(requestedAmountStr),
        currentUsage
      );
      return jsonResponse({ consumeResult });
    }

    if (action === 'summary') {
      const subscription = await getActiveSubscription(teamId);
      const usageByMetric = new Map<UsageMetric, number>();

      if (subscription?.currentPeriodStart && subscription?.currentPeriodEnd) {
        const periodUsage = await getCurrentPeriodUsage(
          teamId,
          subscription.currentPeriodStart,
          subscription.currentPeriodEnd
        );
        for (const [key, value] of periodUsage) {
          usageByMetric.set(key, value);
        }
      }

      const summary = await getCapSummaryForTeam(teamId, usageByMetric);
      return jsonResponse({ summary });
    }

    if (metric && (isActive === undefined || isActive)) {
      const cap = await getActiveUsageCap(teamId, metric);
      return jsonResponse({ caps: cap ? [cap] : [] });
    }

    const caps = await getTeamUsageCaps(teamId, { metric, isActive });
    return jsonResponse({ caps });
  } catch (error) {
    return jsonResponse(
      { error: 'Failed to fetch caps', message: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { teamId, planId, metric, softLimit, hardLimit, isPlanDefault, effectiveStart, effectiveEnd } = body;

    if (!teamId || !metric || softLimit === undefined || hardLimit === undefined) {
      return jsonResponse(
        { error: 'teamId, metric, softLimit, and hardLimit are required' },
        { status: 400 }
      );
    }

    if (!(await validateTeamId(teamId))) {
      return jsonResponse({ error: 'Invalid teamId' }, { status: 400 });
    }

    const input: CreateUsageCapInput = {
      teamId,
      planId,
      metric: metric as UsageMetric,
      softLimit: Number(softLimit),
      hardLimit: Number(hardLimit),
      isPlanDefault,
      effectiveStart: effectiveStart ? new Date(effectiveStart) : undefined,
      effectiveEnd: effectiveEnd ? new Date(effectiveEnd) : undefined,
    };

    const cap = await createUsageCap(input);
    return jsonResponse({ cap }, { status: 201 });
  } catch (error) {
    return jsonResponse(
      { error: 'Failed to create cap', message: (error as Error).message },
      { status: 500 }
    );
  }
}
