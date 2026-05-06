import { NextRequest, NextResponse } from 'next/server';
import { listPlans, createPlan, getPlanBySlug, type CreatePlanInput } from '@/lib/plans';
import { PlanInterval } from '@prisma/client';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const isActive = searchParams.get('isActive') === 'true' ? true : 
                     searchParams.get('isActive') === 'false' ? false : undefined;
    const isPublic = searchParams.get('isPublic') === 'true' ? true : 
                     searchParams.get('isPublic') === 'false' ? false : undefined;

    const plans = await listPlans({ isActive, isPublic });
    return NextResponse.json({ plans });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch plans', message: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, slug, price, description, currency, interval, intervalCount, isPublic, features, metadata } = body;

    if (!name || !slug || price === undefined) {
      return NextResponse.json(
        { error: 'Name, slug, and price are required' },
        { status: 400 }
      );
    }

    const existingPlan = await getPlanBySlug(slug);
    if (existingPlan) {
      return NextResponse.json(
        { error: 'Plan with this slug already exists' },
        { status: 409 }
      );
    }

    const input: CreatePlanInput = {
      name,
      slug,
      price: Number(price),
      description,
      currency,
      interval: interval as PlanInterval,
      intervalCount: intervalCount ? Number(intervalCount) : undefined,
      isPublic,
      features,
      metadata,
    };

    const plan = await createPlan(input);
    return NextResponse.json({ plan }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to create plan', message: (error as Error).message },
      { status: 500 }
    );
  }
}
