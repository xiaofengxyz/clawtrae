import { NextRequest, NextResponse } from 'next/server';
import { estimateCurrentBill, getQuickEstimate, calculateOverageCharge, estimateEndOfPeriodCost } from '@/lib/estimation';
import { getActiveSubscription } from '@/lib/plans';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const teamId = searchParams.get('teamId');
    const action = searchParams.get('action');

    if (!teamId) {
      return NextResponse.json(
        { error: 'teamId query parameter is required' },
        { status: 400 }
      );
    }

    const subscription = await getActiveSubscription(teamId);

    if (!subscription) {
      return NextResponse.json(
        { error: 'No active subscription found for this team' },
        { status: 404 }
      );
    }

    if (action === 'quick') {
      const estimate = await getQuickEstimate(teamId, subscription);
      return NextResponse.json({ estimate });
    }

    const estimation = await estimateCurrentBill(teamId, subscription);
    return NextResponse.json({ estimation });
  } catch (error) {
    return NextResponse.json(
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
        return NextResponse.json(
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
      return NextResponse.json({ charge });
    }

    if (action === 'estimate_end_cost') {
      if (currentCost === undefined || daysElapsed === undefined || daysRemaining === undefined) {
        return NextResponse.json(
          { error: 'currentCost, daysElapsed, and daysRemaining are required' },
          { status: 400 }
        );
      }
      const estimatedCost = estimateEndOfPeriodCost(
        Number(currentCost),
        Number(daysElapsed),
        Number(daysRemaining)
      );
      return NextResponse.json({ estimatedCost });
    }

    return NextResponse.json(
      { error: 'Invalid action. Use: calculate_overage, estimate_end_cost' },
      { status: 400 }
    );
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to perform calculation', message: (error as Error).message },
      { status: 500 }
    );
  }
}
