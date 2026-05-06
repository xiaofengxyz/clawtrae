import { NextRequest, NextResponse } from 'next/server';
import { createAlert, getAlertById, listAlerts, markAlertAsSent, acknowledgeAlert, dismissAlert, getPendingAlerts, checkAndCreateUsageAlerts, createInvoiceReminderAlert, getTeamAlertSummary, type CreateAlertInput } from '@/lib/alerts';
import { AlertType, AlertStatus, UsageMetric } from '@prisma/client';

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
      return NextResponse.json({ alerts });
    }

    if (action === 'summary' && teamId && fromStr && toStr) {
      const summary = await getTeamAlertSummary(
        teamId,
        new Date(fromStr),
        new Date(toStr)
      );
      return NextResponse.json({ summary });
    }

    if (alertId) {
      const alert = await getAlertById(alertId);
      if (!alert) {
        return NextResponse.json({ error: 'Alert not found' }, { status: 404 });
      }
      return NextResponse.json({ alert });
    }

    if (!teamId) {
      return NextResponse.json(
        { error: 'teamId query parameter is required when not fetching by id' },
        { status: 400 }
      );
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
    return NextResponse.json({ alerts });
  } catch (error) {
    return NextResponse.json(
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
      return NextResponse.json({ alert });
    }

    if (action === 'acknowledge' && alertId) {
      const alert = await acknowledgeAlert(alertId);
      return NextResponse.json({ alert });
    }

    if (action === 'dismiss' && alertId) {
      const alert = await dismissAlert(alertId);
      return NextResponse.json({ alert });
    }

    if (action === 'check_usage' && teamId && metric && currentUsage !== undefined && softLimit !== undefined && hardLimit !== undefined) {
      const alert = await checkAndCreateUsageAlerts(
        teamId,
        metric as UsageMetric,
        Number(currentUsage),
        Number(softLimit),
        Number(hardLimit),
        previousUsage !== undefined ? Number(previousUsage) : 0
      );
      return NextResponse.json({ alert, created: !!alert });
    }

    if (action === 'invoice_reminder' && teamId && invoiceId && invoiceNumber && dueDate && amountDue !== undefined) {
      const alert = await createInvoiceReminderAlert(
        teamId,
        invoiceId,
        invoiceNumber,
        new Date(dueDate),
        Number(amountDue)
      );
      return NextResponse.json({ alert });
    }

    if (!teamId || !type || !message) {
      return NextResponse.json(
        { error: 'teamId, type, and message are required for creating alert' },
        { status: 400 }
      );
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
    return NextResponse.json({ alert }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to process alert', message: (error as Error).message },
      { status: 500 }
    );
  }
}
