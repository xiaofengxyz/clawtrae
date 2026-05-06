import { NextRequest, NextResponse } from 'next/server';
import { getPlanById, updatePlan, deactivatePlan, getPlanWithSubscriptions } from '@/lib/plans';

export async function GET(
  _request: NextRequest,
  { params }: { params: { planId: string } }
) {
  try {
    const plan = await getPlanWithSubscriptions(params.planId);
    if (!plan) {
      return NextResponse.json({ error: 'Plan not found' }, { status: 404 });
    }
    return NextResponse.json({ plan });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch plan', message: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { planId: string } }
) {
  try {
    const existingPlan = await getPlanById(params.planId);
    if (!existingPlan) {
      return NextResponse.json({ error: 'Plan not found' }, { status: 404 });
    }

    const body = await request.json();
    const { name, description, price, isPublic, isActive, features, metadata } = body;

    const plan = await updatePlan(params.planId, {
      name,
      description,
      price: price !== undefined ? Number(price) : undefined,
      isPublic,
      isActive,
      features,
      metadata,
    });

    return NextResponse.json({ plan });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to update plan', message: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { planId: string } }
) {
  try {
    const existingPlan = await getPlanById(params.planId);
    if (!existingPlan) {
      return NextResponse.json({ error: 'Plan not found' }, { status: 404 });
    }

    const plan = await deactivatePlan(params.planId);
    return NextResponse.json({ success: true, plan });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to deactivate plan', message: (error as Error).message },
      { status: 500 }
    );
  }
}
