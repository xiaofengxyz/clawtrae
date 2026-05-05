import { PrismaClient, SubscriptionStatus, InvoiceStatus, UsagePeriodStatus } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import prisma from '../prisma';
import { repositories } from '../repositories';
import {
  NotFoundError,
  BillingError,
  SubscriptionError,
  ConflictError,
} from '../errors';
import {
  UsageType,
  UsageLimits,
  UsageMetrics,
  BillingEstimate,
  OverageConfig,
} from '../types';
import {
  decimalToNumber,
  numberToDecimal,
  formatCurrency,
  calculateDaysRemaining,
  calculateNextBillingDate,
  calculatePeriodEnd,
} from '../utils';
import { InvoiceStateMachine, validateInvoiceTransition } from './state-machine.service';

export interface BillingConfig {
  taxRate: Decimal;
  currency: string;
  overageConfig: OverageConfig;
}

const DEFAULT_BILLING_CONFIG: BillingConfig = {
  taxRate: new Decimal(0),
  currency: 'USD',
  overageConfig: {
    enabled: true,
    pricePerUnit: {
      apiCall: new Decimal('0.001'),
      storage: new Decimal('0.05'),
      bandwidth: new Decimal('0.01'),
      compute: new Decimal('0.10'),
    },
    hardCap: false,
  },
};

export class BillingService {
  constructor(
    private readonly prismaClient: PrismaClient = prisma,
    private readonly config: BillingConfig = DEFAULT_BILLING_CONFIG
  ) {}

  async calculateEstimate(teamId: string): Promise<BillingEstimate> {
    const subscription = await repositories.teamSubscription.findActiveByTeamId(teamId);

    if (!subscription) {
      throw new NotFoundError('No active subscription found for team', { teamId });
    }

    if (subscription.status !== SubscriptionStatus.ACTIVE) {
      throw new SubscriptionError(
        `Cannot calculate estimate for subscription in ${subscription.status} status`,
        subscription.status
      );
    }

    const period = await repositories.usagePeriod.findActiveByTeamId(teamId);

    if (!period) {
      return {
        basePrice: subscription.plan.basePrice,
        usageCost: new Decimal(0),
        overageCost: new Decimal(0),
        tax: new Decimal(0),
        total: subscription.plan.basePrice,
        breakdown: [],
      };
    }

    const limits: UsageLimits = {
      apiCall: period.apiCallLimit,
      storage: period.storageLimit,
      bandwidth: period.bandwidthLimit,
      compute: period.computeLimit,
    };

    const usage: UsageMetrics = {
      apiCall: period.apiCallUsage,
      storage: period.storageUsage,
      bandwidth: period.bandwidthUsage,
      compute: period.computeUsage,
    };

    const breakdown: BillingEstimate['breakdown'] = [];
    let totalUsageCost = new Decimal(0);
    let totalOverageCost = new Decimal(0);

    const types: UsageType[] = ['apiCall', 'storage', 'bandwidth', 'compute'];

    for (const type of types) {
      const typeUsage = usage[type];
      const typeLimit = limits[type];
      const pricePerUnit = this.config.overageConfig.pricePerUnit[type] ?? new Decimal(0);

      let cost = new Decimal(0);
      let overage = 0;
      let overageCost = new Decimal(0);

      if (typeLimit !== null && typeLimit !== undefined && typeLimit > 0) {
        if (typeUsage > typeLimit) {
          overage = typeUsage - typeLimit;
          if (this.config.overageConfig.enabled) {
            overageCost = pricePerUnit.mul(overage);
          }
        }
      }

      breakdown.push({
        type,
        usage: typeUsage,
        limit: typeLimit,
        cost,
        overage,
        overageCost,
      });

      totalUsageCost = totalUsageCost.add(cost);
      totalOverageCost = totalOverageCost.add(overageCost);
    }

    const basePrice = subscription.plan.basePrice;
    const subtotal = basePrice.add(totalUsageCost).add(totalOverageCost);
    const tax = subtotal.mul(this.config.taxRate);
    const total = subtotal.add(tax);

    const estimate: BillingEstimate = {
      basePrice,
      usageCost: totalUsageCost,
      overageCost: totalOverageCost,
      tax,
      total,
      breakdown,
    };

    await repositories.usagePeriod.update(period.id, {
      estimatedCost: total,
    });

    return estimate;
  }

  async getBillingSummary(teamId: string) {
    const subscription = await repositories.teamSubscription.findActiveByTeamId(teamId);

    if (!subscription) {
      throw new NotFoundError('No active subscription found for team', { teamId });
    }

    const period = await repositories.usagePeriod.findActiveByTeamId(teamId);
    const estimate = await this.calculateEstimate(teamId);
    const outstandingInvoices = await repositories.invoice.getOutstandingInvoices(teamId);
    const totalOutstanding = await repositories.invoice.getTotalOutstandingAmount(teamId);

    const latestInvoice = await repositories.invoice.getLatestInvoice(teamId);

    const daysUntilBilling = subscription.nextBillingDate
      ? calculateDaysRemaining(subscription.nextBillingDate)
      : null;

    return {
      teamId,
      subscription: {
        id: subscription.id,
        planName: subscription.plan.name,
        planSlug: subscription.plan.slug,
        status: subscription.status,
        billingCycle: subscription.plan.billingCycle,
        basePrice: subscription.plan.basePrice,
        startDate: subscription.startDate,
        endDate: subscription.endDate,
        nextBillingDate: subscription.nextBillingDate,
        daysUntilBilling,
      },
      currentPeriod: period
        ? {
            id: period.id,
            start: period.periodStart,
            end: period.periodEnd,
            daysRemaining: calculateDaysRemaining(period.periodEnd),
            estimatedCost: period.estimatedCost,
            actualCost: period.actualCost,
          }
        : null,
      estimate: {
        basePrice: estimate.basePrice,
        usageCost: estimate.usageCost,
        overageCost: estimate.overageCost,
        tax: estimate.tax,
        total: estimate.total,
        formatted: {
          basePrice: formatCurrency(estimate.basePrice, this.config.currency),
          usageCost: formatCurrency(estimate.usageCost, this.config.currency),
          overageCost: formatCurrency(estimate.overageCost, this.config.currency),
          tax: formatCurrency(estimate.tax, this.config.currency),
          total: formatCurrency(estimate.total, this.config.currency),
        },
      },
      invoices: {
        outstanding: outstandingInvoices.map((inv) => ({
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          status: inv.status,
          amount: inv.amount,
          tax: inv.tax,
          dueDate: inv.dueDate,
          formattedAmount: formatCurrency(inv.amount.add(inv.tax), this.config.currency),
        })),
        totalOutstanding,
        formattedTotalOutstanding: formatCurrency(totalOutstanding, this.config.currency),
        latest: latestInvoice
          ? {
              id: latestInvoice.id,
              invoiceNumber: latestInvoice.invoiceNumber,
              status: latestInvoice.status,
              amount: latestInvoice.amount,
              dueDate: latestInvoice.dueDate,
              periodStart: latestInvoice.periodStart,
              periodEnd: latestInvoice.periodEnd,
            }
          : null,
      },
      breakdown: estimate.breakdown.map((item) => ({
        ...item,
        formattedOverageCost: formatCurrency(item.overageCost, this.config.currency),
      })),
    };
  }

  async createInvoiceForPeriod(periodId: string) {
    const period = await this.prismaClient.usagePeriod.findUnique({
      where: { id: periodId },
      include: {
        subscription: {
          include: {
            plan: true,
          },
        },
      },
    });

    if (!period) {
      throw new NotFoundError('Usage period not found', { periodId });
    }

    const existingInvoices = await repositories.invoice.getInvoicesByPeriod(periodId);
    const hasPaidOrPendingInvoice = existingInvoices.some(
      (inv) => inv.status === InvoiceStatus.PAID || inv.status === InvoiceStatus.PENDING
    );

    if (hasPaidOrPendingInvoice) {
      throw new ConflictError('Invoice already exists for this period', { periodId });
    }

    const estimate = await this.calculateEstimate(period.teamId);

    const invoice = await repositories.invoice.createInvoice(period.teamId, estimate.total, {
      periodId: period.id,
      subscriptionId: period.subscriptionId,
      tax: estimate.tax,
      currency: this.config.currency,
      periodStart: period.periodStart,
      periodEnd: period.periodEnd,
      metadata: {
        basePrice: estimate.basePrice.toString(),
        usageCost: estimate.usageCost.toString(),
        overageCost: estimate.overageCost.toString(),
        breakdown: estimate.breakdown.map((item) => ({
          ...item,
          cost: item.cost.toString(),
          overageCost: item.overageCost.toString(),
        })),
      },
    });

    await repositories.invoice.markAsPending(invoice.id);

    return invoice;
  }

  async issueInvoice(invoiceId: string) {
    const invoice = await repositories.invoice.findByIdOrThrow(invoiceId);

    validateInvoiceTransition(invoice.status, InvoiceStatus.PENDING);

    return repositories.invoice.markAsPending(invoiceId);
  }

  async payInvoice(invoiceId: string, paidAt?: Date) {
    const invoice = await repositories.invoice.findByIdOrThrow(invoiceId);

    if (
      invoice.status !== InvoiceStatus.PENDING &&
      invoice.status !== InvoiceStatus.OVERDUE
    ) {
      throw new BillingError(`Cannot pay invoice in ${invoice.status} status`, {
        status: invoice.status,
      });
    }

    return this.prismaClient.$transaction(async (tx) => {
      const txPrisma = tx as PrismaClient;

      const updatedInvoice = await txPrisma.invoice.update({
        where: { id: invoiceId },
        data: {
          status: InvoiceStatus.PAID,
          paidAt: paidAt ?? new Date(),
        },
      });

      if (invoice.periodId) {
        await txPrisma.usagePeriod.update({
          where: { id: invoice.periodId },
          data: {
            actualCost: invoice.amount.add(invoice.tax),
          },
        });
      }

      return updatedInvoice;
    });
  }

  async cancelInvoice(invoiceId: string, reason?: string) {
    const invoice = await repositories.invoice.findByIdOrThrow(invoiceId);

    if (
      invoice.status === InvoiceStatus.PAID ||
      invoice.status === InvoiceStatus.CANCELLED
    ) {
      throw new ConflictError(`Cannot cancel invoice in ${invoice.status} status`, {
        status: invoice.status,
      });
    }

    return repositories.invoice.cancel(invoiceId, reason);
  }

  async processOverdueInvoices() {
    const now = new Date();
    const overdueInvoices = await this.prismaClient.invoice.findMany({
      where: {
        status: InvoiceStatus.PENDING,
        dueDate: { lt: now },
      },
      include: {
        team: true,
      },
    });

    const results = [];

    for (const invoice of overdueInvoices) {
      try {
        validateInvoiceTransition(invoice.status, InvoiceStatus.OVERDUE);
        await repositories.invoice.markAsOverdue(invoice.id);
        results.push({
          invoiceId: invoice.id,
          teamId: invoice.teamId,
          status: 'marked_overdue',
        });
      } catch (error) {
        results.push({
          invoiceId: invoice.id,
          teamId: invoice.teamId,
          status: 'failed',
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    return results;
  }

  async getInvoiceHistory(teamId: string, limit: number = 10) {
    const invoices = await this.prismaClient.invoice.findMany({
      where: { teamId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        period: true,
      },
    });

    return invoices.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      status: inv.status,
      amount: inv.amount,
      tax: inv.tax,
      total: inv.amount.add(inv.tax),
      currency: inv.currency,
      dueDate: inv.dueDate,
      paidAt: inv.paidAt,
      cancelledAt: inv.cancelledAt,
      periodStart: inv.periodStart,
      periodEnd: inv.periodEnd,
      createdAt: inv.createdAt,
      formattedTotal: formatCurrency(inv.amount.add(inv.tax), inv.currency),
    }));
  }
}

export const billingService = new BillingService();
