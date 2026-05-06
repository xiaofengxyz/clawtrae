import { NextRequest, NextResponse } from 'next/server';
import { createSubscription, activateSubscription, cancelSubscription, getActiveSubscription, getSubscriptionsByTeam, type CreateSubscriptionInput } from '@/lib/plans';
import { SubscriptionStatus } from '@prisma/client';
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
    const statusStr = searchParams.get('status');

    if (!teamId) {
      return jsonResponse(
        { error: 'teamId query parameter is required' },
        { status: 400 }
      );
    }

    if (!(await validateTeamId(teamId))) {
      return jsonResponse({ error: 'Invalid teamId' }, { status: 400 });
    }

    let status: SubscriptionStatus[] | undefined;
    if (statusStr) {
      status = statusStr.split(',') as SubscriptionStatus[];
    }

    if (statusStr === 'active') {
      const subscription = await getActiveSubscription(teamId);
      return jsonResponse({ subscriptions: subscription ? [subscription] : [] });
    }

    const subscriptions = await getSubscriptionsByTeam(teamId, { status });
    return jsonResponse({ subscriptions });
  } catch (error) {
    return jsonResponse(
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
      return jsonResponse(
        { error: 'teamId and planId are required' },
        { status: 400 }
      );
    }

    if (!(await validateTeamId(teamId))) {
      return jsonResponse({ error: 'Invalid teamId' }, { status: 400 });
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

    return jsonResponse({ subscription }, { status: 201 });
  } catch (error) {
    return jsonResponse(
      { error: 'Failed to create subscription', message: (error as Error).message },
      { status: 500 }
    );
  }
}
