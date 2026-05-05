import { NextRequest } from 'next/server';
import { createSuccessResponse, handleApiError } from '../../../response';
import { usageService } from '@/lib/services/usage.service';

export const dynamic = 'force-dynamic';

interface Params {
  params: {
    teamId: string;
  };
}

export async function GET(request: NextRequest, { params }: Params) {
  try {
    const { teamId } = params;

    const usageStatus = await usageService.getUsageStatus(teamId);

    const thresholds = {
      warning: 70,
      critical: 90,
      exceeded: 100,
    };

    const thresholdStatus = await usageService.checkThresholds(teamId, thresholds);

    return createSuccessResponse({
      status: usageStatus,
      thresholds: thresholdStatus,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
