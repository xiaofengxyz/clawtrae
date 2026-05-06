import { NextRequest, NextResponse } from 'next/server';
import { getTeamUsageCaps, getActiveUsageCap, createUsageCap, updateUsageCap, deactivateUsageCap, checkUsageAgainstCap, canConsume, getCapSummaryForTeam, type CreateUsageCapInput, type UpdateUsageCapInput } from '@/lib/caps';
import { getCurrentPeriodUsage } from '@/lib/usage';
import { getActiveSubscription } from '@/lib/plans';
import { UsageMetric } from '@prisma/client';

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
      return NextResponse.json(
        { error: 'teamId query parameter is required' },
        { status: 400 }
      );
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
      return NextResponse.json({ checkResult });
    }

    if (action === 'can_consume' && metric && requestedAmountStr !== undefined) {
      const currentUsage = Number(currentUsageStr || 0);
      const consumeResult = await canConsume(
        teamId,
        metric,
        Number(requestedAmountStr),
        currentUsage
      );
      return NextResponse.json({ consumeResult });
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
      return NextResponse.json({ summary });
    }

    if (metric && (isActive === undefined || isActive)) {
      const cap = await getActiveUsageCap(teamId, metric);
      return NextResponse.json({ caps: cap ? [cap] : [] });
    }

    const caps = await getTeamUsageCaps(teamId, { metric, isActive });
    return NextResponse.json({ caps });
  } catch (error) {
    return NextResponse.json(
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
      return NextResponse.json(
        { error: 'teamId, metric, softLimit, and hardLimit are required' },
        { status: 400 }
      );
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
    return NextResponse.json({ cap }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to create cap', message: (error as Error).message },
      { status: 500 }
    );
  }
}
