import { NextRequest } from 'next/server';
import { createSuccessResponse, handleApiError } from '../../../response';
import { alertService } from '@/lib/services/alert.service';

export const dynamic = 'force-dynamic';

interface Params {
  params: {
    teamId: string;
  };
}

export async function GET(request: NextRequest, { params }: Params) {
  try {
    const { teamId } = params;

    const activeAlerts = await alertService.getActiveAlerts(teamId);

    return createSuccessResponse({
      alerts: activeAlerts,
      count: activeAlerts.length,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest, { params }: Params) {
  try {
    const { teamId } = params;
    const body = await request.json();
    const { action } = body;

    let result;

    switch (action) {
      case 'check':
        result = await alertService.runAllChecks(teamId);
        break;
      case 'acknowledge':
        if (!body.alertId) {
          throw new Error('alertId is required for acknowledge action');
        }
        result = await alertService.acknowledgeAlert(body.alertId);
        break;
      case 'resolve':
        if (!body.alertId) {
          throw new Error('alertId is required for resolve action');
        }
        result = await alertService.resolveAlert(body.alertId);
        break;
      default:
        throw new Error(`Unknown action: ${action}`);
    }

    return createSuccessResponse(result);
  } catch (error) {
    return handleApiError(error);
  }
}
