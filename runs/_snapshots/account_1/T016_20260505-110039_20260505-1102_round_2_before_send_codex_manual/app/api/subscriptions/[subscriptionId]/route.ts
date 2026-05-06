import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { activateSubscription, cancelSubscription, updateSubscriptionQuantity } from '@/lib/plans';

export async function GET(
  _request: NextRequest,
  { params }: { params: { subscriptionId: string } }
) {
  try {
    const subscription = await prisma.subscription.findUnique({
      where: { id: params.subscriptionId },
      include: { plan: true, invoices: true },
    });

    if (!subscription) {
      return NextResponse.json({ error: 'Subscription not found' }, { status: 404 });
    }

    return NextResponse.json({ subscription });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch subscription', message: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { subscriptionId: string } }
) {
  try {
    const body = await request.json();
    const { action, quantity, atPeriodEnd } = body;

    let subscription;

    switch (action) {
      case 'activate':
        subscription = await activateSubscription(params.subscriptionId);
        break;
      case 'cancel':
        subscription = await cancelSubscription(params.subscriptionId, atPeriodEnd !== false);
        break;
      case 'update_quantity':
        if (quantity === undefined) {
          return NextResponse.json(
            { error: 'quantity is required for update_quantity action' },
            { status: 400 }
          );
        }
        subscription = await updateSubscriptionQuantity(params.subscriptionId, Number(quantity));
        break;
      default:
        return NextResponse.json(
          { error: 'Invalid action. Use: activate, cancel, update_quantity' },
          { status: 400 }
        );
    }

    return NextResponse.json({ subscription });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to perform action', message: (error as Error).message },
      { status: 500 }
    );
  }
}
