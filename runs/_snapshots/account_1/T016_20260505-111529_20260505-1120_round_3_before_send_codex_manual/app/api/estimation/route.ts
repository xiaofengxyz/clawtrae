import { NextRequest, NextResponse } from 'next/server';
import { estimateCurrentBill, getQuickEstimate, calculateOverageCharge, estimateEndOfPeriodCost } from '@/lib/estimation';
import { getActiveSubscription } from '@/lib/plans';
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

    const subscription = await getActiveSubscription(teamId);

    if (!subscription) {
      return jsonResponse(
        { error: 'No active subscription found for this team' },
        { status: 404 }
      );
    }

    if (action === 'quick') {
      const estimate = await getQuickEstimate(teamId, subscription);
      return jsonResponse({ estimate });
    }

    const estimation = await estimateCurrentBill(teamId, subscription);
    return jsonResponse({ estimation });
  } catch (error) {
    return jsonResponse(
      { error: 'Failed to calculate estimation', message: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, currentUsage, includedUnits, overagePrice, tieredPricing, currentCost, daysElapsed, daysRemaining } = body;

    if (action === 'calculate_overage') {
      if (currentUsage === undefined || includedUnits === undefined || overagePrice === undefined) {
        return jsonResponse(
          { error: 'currentUsage, includedUnits, and overagePrice are required' },
          { status: 400 }
        );
      }
      const charge = calculateOverageCharge(
        Number(currentUsage),
        Number(includedUnits),
        Number(overagePrice),
        tieredPricing
      );
      return jsonResponse({ charge });
    }

    if (action === 'estimate_end_cost') {
      if (currentCost === undefined || daysElapsed === undefined || daysRemaining === undefined) {
        return jsonResponse(
          { error: 'currentCost, daysElapsed, and daysRemaining are required' },
          { status: 400 }
        );
      }
      const estimatedCost = estimateEndOfPeriodCost(
        Number(currentCost),
        Number(daysElapsed),
        Number(daysRemaining)
      );
      return jsonResponse({ estimatedCost });
    }

    return jsonResponse(
      { error: 'Invalid action. Use: calculate_overage, estimate_end_cost' },
      { status: 400 }
    );
  } catch (error) {
    return jsonResponse(
      { error: 'Failed to perform calculation', message: (error as Error).message },
      { status: 500 }
    );
  }
}
