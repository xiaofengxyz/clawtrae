import { PrismaClient, AlertLevel, AlertStatus, SubscriptionStatus } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import prisma from '../prisma';
import { repositories } from '../repositories';
import { NotFoundError } from '../errors';
import {
  UsageType,
  UsageThreshold,
  DEFAULT_THRESHOLDS,
  AlertContext,
} from '../types';
import {
  calculateUsagePercentage,
  decimalToNumber,
} from '../utils';
import { usageService } from './usage.service';
import { billingService } from './billing.service';
import {
  AlertStateMachine,
  getAlertLevelForPercentage,
  getPriorityForLevel,
  shouldSendAlert,
  validateAlertTransition,
} from './state-machine.service';

export type AlertType =
  | 'usage_warning'
  | 'usage_critical'
  | 'usage_exceeded'
  | 'billing_due_soon'
  | 'invoice_overdue'
  | 'subscription_expiring'
  | 'subscription_suspended';

export interface AlertThresholdConfig {
  warning: number;
  critical: number;
  cooldownHours: number;
}

const DEFAULT_ALERT_CONFIG: Record<AlertType, AlertThresholdConfig> = {
  usage_warning: { warning: 70, critical: 90, cooldownHours: 24 },
  usage_critical: { warning: 90, critical: 100, cooldownHours: 12 },
  usage_exceeded: { warning: 100, critical: 100, cooldownHours: 6 },
  billing_due_soon: { warning: 3, critical: 1, cooldownHours: 24 },
  invoice_overdue: { warning: 1, critical: 7, cooldownHours: 12 },
  subscription_expiring: { warning: 7, critical: 3, cooldownHours: 24 },
  subscription_suspended: { warning: 0, critical: 0, cooldownHours: 1 },
};

export class AlertService {
  constructor(
    private readonly prismaClient: PrismaClient = prisma,
    private readonly config: Partial<Record<AlertType, AlertThresholdConfig>> = DEFAULT_ALERT_CONFIG
  ) {}

  private getConfig(type: AlertType): AlertThresholdConfig {
    return this.config[type] ?? DEFAULT_ALERT_CONFIG[type];
  }

  async checkAndCreateUsageAlerts(teamId: string): Promise<{ created: number; existing: number }> {
    const usageStatus = await usageService.getUsageStatus(teamId);
    const period = await repositories.usagePeriod.findActiveByTeamId(teamId);

    if (!period) {
      return { created: 0, existing: 0 };
    }

    const types: UsageType[] = ['apiCall', 'storage', 'bandwidth', 'compute'];
    let createdCount = 0;
    let existingCount = 0;

    for (const type of types) {
      const usage = usageStatus.usage[type];
      const limit = usageStatus.limits[type];

      if (limit === null || limit === undefined || limit <= 0) {
        continue;
      }

      const percentage = calculateUsagePercentage(usage, limit);
      if (percentage === null) continue;

      const level = getAlertLevelForPercentage(percentage);
      if (!level) continue;

      let alertType: AlertType;
      if (percentage >= 100) {
        alertType = 'usage_exceeded';
      } else if (percentage >= 90) {
        alertType = 'usage_critical';
      } else if (percentage >= 70) {
        alertType = 'usage_warning';
      } else {
        continue;
      }

      const alertConfig = this.getConfig(alertType);
      const hasRecentAlert = await repositories.alert.hasRecentAlert(
        teamId,
        alertType,
        period.id,
        alertConfig.cooldownHours
      );

      if (hasRecentAlert) {
        existingCount++;
        continue;
      }

      const typeLabels: Record<UsageType, string> = {
        apiCall: 'API Calls',
        storage: 'Storage',
        bandwidth: 'Bandwidth',
        compute: 'Compute',
      };

      const context: AlertContext = {
        teamId,
        periodId: period.id,
        alertType,
        level,
        title: `${typeLabels[type]} Usage ${percentage >= 100 ? 'Exceeded' : 'Alert'}`,
        message: `Your ${typeLabels[type].toLowerCase()} usage is at ${percentage.toFixed(1)}% of your ${limit.toLocaleString()} limit. Current usage: ${usage.toLocaleString()}.`,
        threshold: numberToDecimal(limit),
        currentValue: numberToDecimal(usage),
        percentage: numberToDecimal(percentage),
        metadata: {
          usageType: type,
          limit,
          usage,
          percentage,
        },
      };

      await repositories.alert.createAlert(context);
      createdCount++;
    }

    return { created: createdCount, existing: existingCount };
  }

  async checkAndCreateBillingAlerts(teamId: string): Promise<{ created: number; existing: number }> {
    const summary = await billingService.getBillingSummary(teamId);
    let createdCount = 0;
    let existingCount = 0;

    if (summary.subscription.nextBillingDate) {
      const daysUntil = summary.subscription.daysUntilBilling;
      if (daysUntil !== null && daysUntil <= 7) {
        const alertType: AlertType = 'billing_due_soon';
        const alertConfig = this.getConfig(alertType);

        const hasRecentAlert = await repositories.alert.hasRecentAlert(
          teamId,
          alertType,
          undefined,
          alertConfig.cooldownHours
        );

        if (!hasRecentAlert) {
          const level = daysUntil <= 3 ? AlertLevel.CRITICAL : AlertLevel.WARNING;
          const context: AlertContext = {
            teamId,
            alertType,
            level,
            title: `Billing Due in ${daysUntil} Days`,
            message: `Your next billing cycle begins in ${daysUntil} days. Estimated cost: ${summary.estimate.formatted.total}.`,
            threshold: numberToDecimal(daysUntil),
            currentValue: numberToDecimal(daysUntil),
            metadata: {
              nextBillingDate: summary.subscription.nextBillingDate,
              estimatedCost: summary.estimate.total.toString(),
            },
          };
          await repositories.alert.createAlert(context);
          createdCount++;
        } else {
          existingCount++;
        }
      }
    }

    if (summary.invoices.outstanding.length > 0) {
      for (const invoice of summary.invoices.outstanding) {
        if (invoice.status === 'OVERDUE') {
          const alertType: AlertType = 'invoice_overdue';
          const alertConfig = this.getConfig(alertType);

          const hasRecentAlert = await repositories.alert.hasRecentAlert(
            teamId,
            `${alertType}_${invoice.id}`,
            undefined,
            alertConfig.cooldownHours
          );

          if (!hasRecentAlert) {
            const context: AlertContext = {
              teamId,
              alertType,
              level: AlertLevel.CRITICAL,
              title: 'Invoice Overdue',
              message: `Invoice ${invoice.invoiceNumber} is overdue. Amount due: ${invoice.formattedAmount}.`,
              threshold: numberToDecimal(0),
              currentValue: numberToDecimal(-1),
              metadata: {
                invoiceId: invoice.id,
                invoiceNumber: invoice.invoiceNumber,
                amount: invoice.amount.toString(),
                dueDate: invoice.dueDate,
              },
            };
            await repositories.alert.createAlert(context);
            createdCount++;
          } else {
            existingCount++;
          }
        }
      }
    }

    return { created: createdCount, existing: existingCount };
  }

  async checkAndCreateSubscriptionAlerts(teamId: string): Promise<{ created: number; existing: number }> {
    const subscription = await repositories.teamSubscription.findActiveByTeamId(teamId);
    if (!subscription) {
      return { created: 0, existing: 0 };
    }

    let createdCount = 0;
    let existingCount = 0;

    if (subscription.endDate) {
      const now = new Date();
      const daysUntilEnd = Math.max(
        0,
        Math.ceil((subscription.endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
      );

      if (daysUntilEnd <= 7) {
        const alertType: AlertType = 'subscription_expiring';
        const alertConfig = this.getConfig(alertType);

        const hasRecentAlert = await repositories.alert.hasRecentAlert(
          teamId,
          alertType,
          undefined,
          alertConfig.cooldownHours
        );

        if (!hasRecentAlert) {
          const level = daysUntilEnd <= 3 ? AlertLevel.CRITICAL : AlertLevel.WARNING;
          const context: AlertContext = {
            teamId,
            alertType,
            level,
            title: 'Subscription Expiring Soon',
            message: `Your subscription will expire in ${daysUntilEnd} days on ${subscription.endDate.toLocaleDateString()}.`,
            threshold: numberToDecimal(7),
            currentValue: numberToDecimal(daysUntilEnd),
            metadata: {
              subscriptionId: subscription.id,
              endDate: subscription.endDate,
              planName: subscription.plan.name,
            },
          };
          await repositories.alert.createAlert(context);
          createdCount++;
        } else {
          existingCount++;
        }
      }
    }

    if (subscription.status === SubscriptionStatus.SUSPENDED) {
      const alertType: AlertType = 'subscription_suspended';
      const alertConfig = this.getConfig(alertType);

      const hasRecentAlert = await repositories.alert.hasRecentAlert(
        teamId,
        alertType,
        undefined,
        alertConfig.cooldownHours
      );

      if (!hasRecentAlert) {
        const context: AlertContext = {
          teamId,
          alertType,
          level: AlertLevel.CRITICAL,
          title: 'Subscription Suspended',
          message: `Your subscription has been suspended. Please update your billing information or contact support.`,
          metadata: {
            subscriptionId: subscription.id,
            status: subscription.status,
            cancellationReason: subscription.cancellationReason,
          },
        };
        await repositories.alert.createAlert(context);
        createdCount++;
      } else {
        existingCount++;
      }
    }

    return { created: createdCount, existing: existingCount };
  }

  async runAllChecks(teamId: string): Promise<{
    usage: { created: number; existing: number };
    billing: { created: number; existing: number };
    subscription: { created: number; existing: number };
    total: { created: number; existing: number };
  }> {
    const [usage, billing, subscription] = await Promise.all([
      this.checkAndCreateUsageAlerts(teamId).catch(() => ({ created: 0, existing: 0 })),
      this.checkAndCreateBillingAlerts(teamId).catch(() => ({ created: 0, existing: 0 })),
      this.checkAndCreateSubscriptionAlerts(teamId).catch(() => ({ created: 0, existing: 0 })),
    ]);

    return {
      usage,
      billing,
      subscription,
      total: {
        created: usage.created + billing.created + subscription.created,
        existing: usage.existing + billing.existing + subscription.existing,
      },
    };
  }

  async getActiveAlerts(teamId: string) {
    const alerts = await repositories.alert.getActiveAlerts(teamId);

    return alerts.map((alert) => ({
      id: alert.id,
      teamId: alert.teamId,
      periodId: alert.periodId,
      alertType: alert.alertType,
      level: alert.level,
      status: alert.status,
      title: alert.title,
      message: alert.message,
      threshold: decimalToNumber(alert.threshold),
      currentValue: decimalToNumber(alert.currentValue),
      percentage: decimalToNumber(alert.percentage),
      metadata: alert.metadata,
      createdAt: alert.createdAt,
      sentAt: alert.sentAt,
      acknowledgedAt: alert.acknowledgedAt,
    }));
  }

  async acknowledgeAlert(alertId: string) {
    const alert = await repositories.alert.findByIdOrThrow(alertId);

    validateAlertTransition(alert.status, AlertStatus.ACKNOWLEDGED);

    return repositories.alert.markAsAcknowledged(alertId);
  }

  async resolveAlert(alertId: string) {
    const alert = await repositories.alert.findByIdOrThrow(alertId);

    validateAlertTransition(alert.status, AlertStatus.RESOLVED);

    return repositories.alert.markAsResolved(alertId);
  }

  async resolveAllForPeriod(periodId: string) {
    return repositories.alert.resolveAllForPeriod(periodId);
  }

  async markAlertAsSent(alertId: string) {
    const alert = await repositories.alert.findByIdOrThrow(alertId);

    if (alert.status !== AlertStatus.PENDING) {
      return alert;
    }

    return repositories.alert.markAsSent(alertId);
  }

  async getPendingAlertsToSend(teamId?: string) {
    const pending = await repositories.alert.getPendingAlerts(teamId);

    return pending.filter((alert) => {
      const cooldownHours =
        this.config[alert.alertType as AlertType]?.cooldownHours ??
        DEFAULT_ALERT_CONFIG[alert.alertType as AlertType]?.cooldownHours ??
        24;

      return shouldSendAlert(alert.level, alert.sentAt, cooldownHours);
    });
  }
}

export const alertService = new AlertService();

function numberToDecimal(num: number | null | undefined): Decimal | undefined {
  if (num === null || num === undefined) return undefined;
  return new Decimal(num);
}
