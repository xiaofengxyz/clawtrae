import { NextRequest } from 'next/server';
import { createSuccessResponse, handleApiError } from '../../../../response';
import { usageService } from '@/lib/services/usage.service';
import { UsageEventType } from '@prisma/client';

export const dynamic = 'force-dynamic';

interface Params {
  params: {
    teamId: string;
  };
}

export async function GET(request: NextRequest, { params }: Params) {
  try {
    const { teamId } = params;
    const searchParams = request.nextUrl.searchParams;

    const startDate = searchParams.get('startDate')
      ? new Date(searchParams.get('startDate')!)
      : undefined;
    const endDate = searchParams.get('endDate')
      ? new Date(searchParams.get('endDate')!)
      : undefined;
    const eventType = searchParams.get('eventType') as UsageEventType | undefined;

    const aggregate = await usageService.aggregateUsage(teamId, {
      startDate,
      endDate,
      eventType,
    });

    return createSuccessResponse(aggregate);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest, { params }: Params) {
  try {
    const { teamId } = params;
    const body = await request.json();

    const { eventType, quantity, value, resourceId, unit, metadata, timestamp, allowOverage, hardCap } = body;

    if (!eventType) {
      return handleApiError(new Error('eventType is required'));
    }

    const result = await usageService.recordUsage(teamId, eventType, {
      quantity: quantity ? parseInt(quantity, 10) : undefined,
      value: value !== undefined ? value : undefined,
      resourceId,
      unit,
      metadata,
      timestamp: timestamp ? new Date(timestamp) : undefined,
      allowOverage,
      hardCap,
    });

    return createSuccessResponse(result);
  } catch (error) {
    return handleApiError(error);
  }
}
