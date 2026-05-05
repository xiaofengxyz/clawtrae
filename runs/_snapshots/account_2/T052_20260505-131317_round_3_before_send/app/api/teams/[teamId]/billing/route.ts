import { NextRequest } from 'next/server';
import { createSuccessResponse, handleApiError } from '../../../response';
import { billingService } from '@/lib/services/billing.service';

export const dynamic = 'force-dynamic';

interface Params {
  params: {
    teamId: string;
  };
}

export async function GET(request: NextRequest, { params }: Params) {
  try {
    const { teamId } = params;

    const summary = await billingService.getBillingSummary(teamId);

    return createSuccessResponse(summary);
  } catch (error) {
    return handleApiError(error);
  }
}
