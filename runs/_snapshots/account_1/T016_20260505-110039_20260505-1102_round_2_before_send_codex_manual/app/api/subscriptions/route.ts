import { NextRequest, NextResponse } from 'next/server';
import { createSubscription, activateSubscription, cancelSubscription, getActiveSubscription, getSubscriptionsByTeam, type CreateSubscriptionInput } from '@/lib/plans';
import { SubscriptionStatus } from '@prisma/client';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const teamId = searchParams.get('teamId');
    const statusStr = searchParams.get('status');

    if (!teamId) {
      return NextResponse.json(
        { error: 'teamId query parameter is required' },
        { status: 400 }
      );
    }

    let status: SubscriptionStatus[] | undefined;
    if (statusStr) {
      status = statusStr.split(',') as SubscriptionStatus[];
    }

    if (statusStr === 'active') {
      const subscription = await getActiveSubscription(teamId);
      return NextResponse.json({ subscriptions: subscription ? [subscription] : [] });
    }

    const subscriptions = await getSubscriptionsByTeam(teamId, { status });
    return NextResponse.json({ subscriptions });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch subscriptions', message: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { teamId, planId, quantity, trialDays, metadata, autoActivate } = body;

    if (!teamId || !planId) {
      return NextResponse.json(
        { error: 'teamId and planId are required' },
        { status: 400 }
      );
    }

    const input: CreateSubscriptionInput = {
      teamId,
      planId,
      quantity: quantity ? Number(quantity) : undefined,
      trialDays: trialDays ? Number(trialDays) : undefined,
      metadata,
    };

    let subscription = await createSubscription(input);

    if (autoActivate) {
      subscription = await activateSubscription(subscription.id);
    }

    return NextResponse.json({ subscription }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to create subscription', message: (error as Error).message },
      { status: 500 }
    );
  }
}
