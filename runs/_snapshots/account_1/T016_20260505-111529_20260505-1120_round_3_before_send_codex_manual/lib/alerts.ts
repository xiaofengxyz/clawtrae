import { prisma } from './prisma';
import { Alert, AlertType, AlertStatus, UsageMetric } from '@prisma/client';

export interface CreateAlertInput {
  teamId: string;
  type: AlertType;
  metric?: UsageMetric;
  threshold?: number;
  currentValue?: number;
  message: string;
  metadata?: Record<string, unknown>;
}

export const DEFAULT_THRESHOLDS = [0.5, 0.75, 0.9, 1.0];

export async function createAlert(input: CreateAlertInput): Promise<Alert> {
  return prisma.alert.create({
    data: {
      teamId: input.teamId,
      type: input.type,
      metric: input.metric,
      status: AlertStatus.PENDING,
      threshold: input.threshold,
      currentValue: input.currentValue,
      message: input.message,
      metadata: input.metadata || {},
    },
  });
}

export async function getAlertById(id: string): Promise<Alert | null> {
  return prisma.alert.findUnique({
    where: { id },
  });
}

export async function listAlerts(
  teamId: string,
  options?: {
    status?: AlertStatus[];
    type?: AlertType[];
    limit?: number;
    offset?: number;
  }
): Promise<Alert[]> {
  return prisma.alert.findMany({
    where: {
      teamId,
      status: options?.status ? { in: options.status } : undefined,
      type: options?.type ? { in: options.type } : undefined,
    },
    orderBy: { createdAt: 'desc' },
    take: options?.limit || 50,
    skip: options?.offset || 0,
  });
}

export async function markAlertAsSent(alertId: string, sentAt?: Date): Promise<Alert> {
  return prisma.alert.update({
    where: { id: alertId },
    data: {
      status: AlertStatus.SENT,
      sentAt: sentAt || new Date(),
      updatedAt: new Date(),
    },
  });
}

export async function acknowledgeAlert(alertId: string, acknowledgedAt?: Date): Promise<Alert> {
  return prisma.alert.update({
    where: { id: alertId },
    data: {
      status: AlertStatus.ACKNOWLEDGED,
      acknowledgedAt: acknowledgedAt || new Date(),
      updatedAt: new Date(),
    },
  });
}

export async function dismissAlert(alertId: string, dismissedAt?: Date): Promise<Alert> {
  return prisma.alert.update({
    where: { id: alertId },
    data: {
      status: AlertStatus.DISMISSED,
      dismissedAt: dismissedAt || new Date(),
      updatedAt: new Date(),
    },
  });
}

export async function getPendingAlerts(teamId?: string): Promise<Alert[]> {
  return prisma.alert.findMany({
    where: {
      teamId,
      status: AlertStatus.PENDING,
    },
    orderBy: { createdAt: 'asc' },
  });
}

export interface UsageThresholdCheckResult {
  metric: UsageMetric;
  currentUsage: number;
  softLimit: number;
  hardLimit: number;
  crossedThresholds: number[];
  shouldCreateAlert: boolean;
  alertType?: AlertType;
  alertMessage?: string;
}

export function checkUsageThresholds(
  metric: UsageMetric,
  currentUsage: number,
  softLimit: number,
  hardLimit: number,
  previousUsage: number = 0
): UsageThresholdCheckResult {
  const crossedThresholds: number[] = [];
  let shouldCreateAlert = false;
  let alertType: AlertType | undefined;
  let alertMessage: string | undefined;

  if (hardLimit > 0) {
    const currentRatio = currentUsage / hardLimit;
    const previousRatio = previousUsage / hardLimit;

    for (const threshold of DEFAULT_THRESHOLDS) {
      if (previousRatio < threshold && currentRatio >= threshold) {
        crossedThresholds.push(threshold);
        shouldCreateAlert = true;
      }
    }

    if (currentUsage > hardLimit && previousUsage <= hardLimit) {
      alertType = AlertType.OVER_LIMIT;
      alertMessage = `Hard limit exceeded for ${metric}: current usage is ${currentUsage.toFixed(2)}, limit is ${hardLimit.toFixed(2)}`;
    } else if (currentUsage > softLimit && previousUsage <= softLimit) {
      alertType = AlertType.USAGE_THRESHOLD;
      alertMessage = `Soft limit exceeded for ${metric}: current usage is ${currentUsage.toFixed(2)}, soft limit is ${softLimit.toFixed(2)}`;
    } else if (crossedThresholds.length > 0) {
      alertType = AlertType.USAGE_THRESHOLD;
      const highestThreshold = Math.max(...crossedThresholds);
      alertMessage = `Usage for ${metric} has reached ${(highestThreshold * 100).toFixed(0)}% of hard limit. Current: ${currentUsage.toFixed(2)}, Limit: ${hardLimit.toFixed(2)}`;
    }
  }

  return {
    metric,
    currentUsage,
    softLimit,
    hardLimit,
    crossedThresholds,
    shouldCreateAlert,
    alertType,
    alertMessage,
  };
}

export async function checkAndCreateUsageAlerts(
  teamId: string,
  metric: UsageMetric,
  currentUsage: number,
  softLimit: number,
  hardLimit: number,
  previousUsage: number = 0
): Promise<Alert | null> {
  const checkResult = checkUsageThresholds(
    metric,
    currentUsage,
    softLimit,
    hardLimit,
    previousUsage
  );

  if (!checkResult.shouldCreateAlert || !checkResult.alertType || !checkResult.alertMessage) {
    return null;
  }

  const existingRecentAlert = await prisma.alert.findFirst({
    where: {
      teamId,
      metric,
      type: checkResult.alertType,
      createdAt: {
        gte: new Date(Date.now() - 24 * 60 * 60 * 1000),
      },
    },
  });

  if (existingRecentAlert) {
    return null;
  }

  return createAlert({
    teamId,
    type: checkResult.alertType,
    metric,
    threshold: hardLimit,
    currentValue: currentUsage,
    message: checkResult.alertMessage,
    metadata: {
      softLimit,
      hardLimit,
      previousUsage,
      currentUsage,
      crossedThresholds: checkResult.crossedThresholds,
    },
  });
}

export async function createInvoiceReminderAlert(
  teamId: string,
  invoiceId: string,
  invoiceNumber: string,
  dueDate: Date,
  amountDue: number
): Promise<Alert> {
  const daysUntilDue = Math.ceil(
    (dueDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
  );

  let message = '';
  if (daysUntilDue <= 0) {
    message = `Invoice ${invoiceNumber} is overdue! Amount due: ${amountDue.toFixed(2)} CNY`;
  } else if (daysUntilDue <= 3) {
    message = `Invoice ${invoiceNumber} is due in ${daysUntilDue} days. Amount due: ${amountDue.toFixed(2)} CNY`;
  } else {
    message = `Invoice ${invoiceNumber} reminder. Due on ${dueDate.toLocaleDateString()}. Amount due: ${amountDue.toFixed(2)} CNY`;
  }

  const existingRecentAlert = await prisma.alert.findFirst({
    where: {
      teamId,
      type: AlertType.INVOICE_REMINDER,
      metadata: {
        path: ['invoiceId'],
        equals: invoiceId,
      },
      createdAt: {
        gte: new Date(Date.now() - 24 * 60 * 60 * 1000),
      },
    },
  });

  if (existingRecentAlert) {
    return existingRecentAlert;
  }

  return createAlert({
    teamId,
    type: AlertType.INVOICE_REMINDER,
    message,
    metadata: {
      invoiceId,
      invoiceNumber,
      dueDate: dueDate.toISOString(),
      amountDue,
      daysUntilDue,
    },
  });
}

export async function getTeamAlertSummary(
  teamId: string,
  from: Date,
  to: Date
): Promise<{
  totalAlerts: number;
  byType: { type: AlertType; count: number }[];
  byStatus: { status: AlertStatus; count: number }[];
  unacknowledgedCount: number;
  pendingCount: number;
}> {
  const alerts = await prisma.alert.findMany({
    where: {
      teamId,
      createdAt: {
        gte: from,
        lte: to,
      },
    },
  });

  const byType = new Map<AlertType, number>();
  const byStatus = new Map<AlertStatus, number>();
  let unacknowledgedCount = 0;
  let pendingCount = 0;

  for (const alert of alerts) {
    byType.set(alert.type, (byType.get(alert.type) || 0) + 1);
    byStatus.set(alert.status, (byStatus.get(alert.status) || 0) + 1);

    if (alert.status === AlertStatus.PENDING || alert.status === AlertStatus.SENT) {
      unacknowledgedCount++;
    }
    if (alert.status === AlertStatus.PENDING) {
      pendingCount++;
    }
  }

  return {
    totalAlerts: alerts.length,
    byType: Array.from(byType.entries()).map(([type, count]) => ({ type, count })),
    byStatus: Array.from(byStatus.entries()).map(([status, count]) => ({ status, count })),
    unacknowledgedCount,
    pendingCount,
  };
}

export async function batchSendPendingAlerts(
  sendFn: (alert: Alert) => Promise<boolean>
): Promise<{ sent: number; failed: number }> {
  const pendingAlerts = await getPendingAlerts();
  let sent = 0;
  let failed = 0;

  for (const alert of pendingAlerts) {
    try {
      const success = await sendFn(alert);
      if (success) {
        await markAlertAsSent(alert.id);
        sent++;
      } else {
        failed++;
      }
    } catch (error) {
      console.error(`Failed to send alert ${alert.id}:`, error);
      failed++;
    }
  }

  return { sent, failed };
}
