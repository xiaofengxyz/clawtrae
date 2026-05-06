import { NextRequest, NextResponse } from 'next/server';
import { createAlert, getAlertById, listAlerts, markAlertAsSent, acknowledgeAlert, dismissAlert, getPendingAlerts, checkAndCreateUsageAlerts, createInvoiceReminderAlert, getTeamAlertSummary, type CreateAlertInput } from '@/lib/alerts';
import { AlertType, AlertStatus, UsageMetric } from '@prisma/client';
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
    const alertId = searchParams.get('id');
    const statusStr = searchParams.get('status');
    const typeStr = searchParams.get('type');
    const limitStr = searchParams.get('limit');
    const offsetStr = searchParams.get('offset');
    const action = searchParams.get('action');
    const fromStr = searchParams.get('from');
    const toStr = searchParams.get('to');

    if (action === 'pending') {
      const alerts = await getPendingAlerts(teamId || undefined);
      return jsonResponse({ alerts });
    }

    if (action === 'summary' && teamId && fromStr && toStr) {
      if (!(await validateTeamId(teamId))) {
        return jsonResponse({ error: 'Invalid teamId' }, { status: 400 });
      }
      const summary = await getTeamAlertSummary(
        teamId,
        new Date(fromStr),
        new Date(toStr)
      );
      return jsonResponse({ summary });
    }

    if (alertId) {
      const alert = await getAlertById(alertId);
      if (!alert) {
        return jsonResponse({ error: 'Alert not found' }, { status: 404 });
      }
      return jsonResponse({ alert });
    }

    if (!teamId) {
      return jsonResponse(
        { error: 'teamId query parameter is required when not fetching by id' },
        { status: 400 }
      );
    }

    if (!(await validateTeamId(teamId))) {
      return jsonResponse({ error: 'Invalid teamId' }, { status: 400 });
    }

    let status: AlertStatus[] | undefined;
    if (statusStr) {
      status = statusStr.split(',') as AlertStatus[];
    }

    let type: AlertType[] | undefined;
    if (typeStr) {
      type = typeStr.split(',') as AlertType[];
    }

    const limit = limitStr ? parseInt(limitStr, 10) : undefined;
    const offset = offsetStr ? parseInt(offsetStr, 10) : undefined;

    const alerts = await listAlerts(teamId, { status, type, limit, offset });
    return jsonResponse({ alerts });
  } catch (error) {
    return jsonResponse(
      { error: 'Failed to fetch alerts', message: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, alertId, teamId, type, metric, threshold, currentValue, message, metadata, currentUsage, softLimit, hardLimit, previousUsage, invoiceId, invoiceNumber, dueDate, amountDue } = body;

    if (action === 'mark_sent' && alertId) {
      const alert = await markAlertAsSent(alertId);
      return jsonResponse({ alert });
    }

    if (action === 'acknowledge' && alertId) {
      const alert = await acknowledgeAlert(alertId);
      return jsonResponse({ alert });
    }

    if (action === 'dismiss' && alertId) {
      const alert = await dismissAlert(alertId);
      return jsonResponse({ alert });
    }

    if (action === 'check_usage' && teamId && metric && currentUsage !== undefined && softLimit !== undefined && hardLimit !== undefined) {
      if (!(await validateTeamId(teamId))) {
        return jsonResponse({ error: 'Invalid teamId' }, { status: 400 });
      }
      const alert = await checkAndCreateUsageAlerts(
        teamId,
        metric as UsageMetric,
        Number(currentUsage),
        Number(softLimit),
        Number(hardLimit),
        previousUsage !== undefined ? Number(previousUsage) : 0
      );
      return jsonResponse({ alert, created: !!alert });
    }

    if (action === 'invoice_reminder' && teamId && invoiceId && invoiceNumber && dueDate && amountDue !== undefined) {
      if (!(await validateTeamId(teamId))) {
        return jsonResponse({ error: 'Invalid teamId' }, { status: 400 });
      }
      const alert = await createInvoiceReminderAlert(
        teamId,
        invoiceId,
        invoiceNumber,
        new Date(dueDate),
        Number(amountDue)
      );
      return jsonResponse({ alert });
    }

    if (!teamId || !type || !message) {
      return jsonResponse(
        { error: 'teamId, type, and message are required for creating alert' },
        { status: 400 }
      );
    }

    if (!(await validateTeamId(teamId))) {
      return jsonResponse({ error: 'Invalid teamId' }, { status: 400 });
    }

    const input: CreateAlertInput = {
      teamId,
      type: type as AlertType,
      metric: metric as UsageMetric | undefined,
      threshold: threshold !== undefined ? Number(threshold) : undefined,
      currentValue: currentValue !== undefined ? Number(currentValue) : undefined,
      message,
      metadata,
    };

    const alert = await createAlert(input);
    return jsonResponse({ alert }, { status: 201 });
  } catch (error) {
    return jsonResponse(
      { error: 'Failed to process alert', message: (error as Error).message },
      { status: 500 }
    );
  }
}
