import { NextRequest, NextResponse } from 'next/server';
import { getActiveUsageCap, updateUsageCap, deactivateUsageCap, type UpdateUsageCapInput } from '@/lib/caps';
import { prisma } from '@/lib/prisma';

export async function GET(
  _request: NextRequest,
  { params }: { params: { capId: string } }
) {
  try {
    const cap = await prisma.usageCap.findUnique({
      where: { id: params.capId },
    });

    if (!cap) {
      return NextResponse.json({ error: 'Usage cap not found' }, { status: 404 });
    }

    return NextResponse.json({ cap });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch cap', message: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { capId: string } }
) {
  try {
    const body = await request.json();
    const { softLimit, hardLimit, effectiveEnd } = body;

    const input: UpdateUsageCapInput = {
      softLimit: softLimit !== undefined ? Number(softLimit) : undefined,
      hardLimit: hardLimit !== undefined ? Number(hardLimit) : undefined,
      effectiveEnd: effectiveEnd ? new Date(effectiveEnd) : undefined,
    };

    const cap = await updateUsageCap(params.capId, input);
    return NextResponse.json({ cap });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to update cap', message: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { capId: string } }
) {
  try {
    const cap = await deactivateUsageCap(params.capId);
    return NextResponse.json({ success: true, cap });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to deactivate cap', message: (error as Error).message },
      { status: 500 }
    );
  }
}
