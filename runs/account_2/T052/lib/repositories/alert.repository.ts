import { PrismaClient, Alert, AlertLevel, AlertStatus } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { BaseRepository } from './base.repository';
import { NotFoundError } from '../errors';
import { AlertContext } from '../types';

export class AlertRepository extends BaseRepository<
  Alert,
  {
    teamId: string;
    periodId?: string;
    alertType: string;
    level: AlertLevel;
    status?: AlertStatus;
    title: string;
    message: string;
    threshold?: Decimal;
    currentValue?: Decimal;
    percentage?: Decimal;
    metadata?: unknown;
  },
  Partial<{
    status: AlertStatus;
    sentAt: Date;
    acknowledgedAt: Date;
    resolvedAt: Date;
    metadata: unknown;
  }>,
  { id?: string; teamId?: string; periodId?: string; alertType?: string; status?: AlertStatus; level?: AlertLevel }
> {
  constructor(prisma: PrismaClient) {
    super(prisma, 'alert');
  }

  async createAlert(context: AlertContext): Promise<Alert> {
    return this.create({
      teamId: context.teamId,
      periodId: context.periodId,
      alertType: context.alertType,
      level: context.level,
      status: AlertStatus.PENDING,
      title: context.title,
      message: context.message,
      threshold: context.threshold,
      currentValue: context.currentValue,
      percentage: context.percentage,
      metadata: context.metadata as Record<string, unknown>,
    });
  }

  async markAsSent(alertId: string, sentAt?: Date): Promise<Alert> {
    return this.update(alertId, {
      status: AlertStatus.SENT,
      sentAt: sentAt || new Date(),
    });
  }

  async markAsAcknowledged(alertId: string, acknowledgedAt?: Date): Promise<Alert> {
    return this.update(alertId, {
      status: AlertStatus.ACKNOWLEDGED,
      acknowledgedAt: acknowledgedAt || new Date(),
    });
  }

  async markAsResolved(alertId: string, resolvedAt?: Date): Promise<Alert> {
    return this.update(alertId, {
      status: AlertStatus.RESOLVED,
      resolvedAt: resolvedAt || new Date(),
    });
  }

  async getActiveAlerts(teamId: string) {
    return this.findMany(
      {
        teamId,
        status: { in: [AlertStatus.PENDING, AlertStatus.SENT] },
      },
      { orderBy: { level: 'desc', createdAt: 'desc' } }
    );
  }

  async getPendingAlerts(teamId?: string) {
    const where: Record<string, unknown> = { status: AlertStatus.PENDING };
    if (teamId) {
      where.teamId = teamId;
    }
    return this.findMany(where as typeof this.findMany extends (a: infer W, b: unknown) => unknown ? W : never, {
      orderBy: { createdAt: 'asc' },
    });
  }

  async getAlertsByType(teamId: string, alertType: string) {
    return this.findMany(
      { teamId, alertType },
      { orderBy: { createdAt: 'desc' } }
    );
  }

  async getCriticalAlerts(teamId?: string) {
    const where: Record<string, unknown> = { level: AlertLevel.CRITICAL };
    if (teamId) {
      where.teamId = teamId;
    }
    return this.findMany(where as typeof this.findMany extends (a: infer W, b: unknown) => unknown ? W : never, {
      orderBy: { createdAt: 'desc' },
    });
  }

  async hasRecentAlert(
    teamId: string,
    alertType: string,
    periodId?: string,
    thresholdHours: number = 24
  ): Promise<boolean> {
    const since = new Date(Date.now() - thresholdHours * 60 * 60 * 1000);

    const where: Record<string, unknown> = {
      teamId,
      alertType,
      createdAt: { gte: since },
      status: { in: [AlertStatus.PENDING, AlertStatus.SENT] },
    };

    if (periodId) {
      where.periodId = periodId;
    }

    const count = await this.count(where as typeof this.count extends (a: infer W) => unknown ? W : never);
    return count > 0;
  }

  async resolveAllForPeriod(periodId: string): Promise<number> {
    return this.updateMany(
      { periodId, status: { not: AlertStatus.RESOLVED } },
      { status: AlertStatus.RESOLVED, resolvedAt: new Date() }
    );
  }

  async acknowledgeAllForTeam(teamId: string): Promise<number> {
    return this.updateMany(
      { teamId, status: { in: [AlertStatus.PENDING, AlertStatus.SENT] } },
      { status: AlertStatus.ACKNOWLEDGED, acknowledgedAt: new Date() }
    );
  }
}
