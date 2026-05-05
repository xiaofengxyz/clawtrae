import { PrismaClient, Invoice, InvoiceStatus } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { BaseRepository } from './base.repository';
import { NotFoundError, BillingError, ConflictError } from '../errors';
import { generateInvoiceNumber } from '../utils';
import { validateInvoiceTransition } from '../services/state-machine.service';
import { globalCache, buildCacheKey, cacheInvalidator, SHORT_TTL_MS } from '../services/cache.service';

export class InvoiceRepository extends BaseRepository<
  Invoice,
  {
    teamId: string;
    periodId?: string;
    subscriptionId?: string;
    invoiceNumber?: string;
    status?: InvoiceStatus;
    amount: Decimal;
    tax?: Decimal;
    currency?: string;
    dueDate: Date;
    periodStart?: Date;
    periodEnd?: Date;
    metadata?: unknown;
  },
  Partial<{
    status: InvoiceStatus;
    amount: Decimal;
    tax: Decimal;
    dueDate: Date;
    paidAt: Date;
    cancelledAt: Date;
    metadata: unknown;
  }>,
  { id?: string; teamId?: string; periodId?: string; status?: InvoiceStatus; invoiceNumber?: string }
> {
  constructor(prisma: PrismaClient) {
    super(prisma, 'invoice');
  }

  async findByInvoiceNumber(invoiceNumber: string) {
    const cacheKey = buildCacheKey('invoice', 'number', invoiceNumber);
    return globalCache.getOrSet(
      cacheKey,
      () => this.findOne({ invoiceNumber }),
      { ttlMs: SHORT_TTL_MS }
    );
  }

  async createInvoice(
    teamId: string,
    amount: Decimal,
    options?: {
      periodId?: string;
      subscriptionId?: string;
      tax?: Decimal;
      currency?: string;
      dueDate?: Date;
      periodStart?: Date;
      periodEnd?: Date;
      metadata?: unknown;
    }
  ) {
    const now = new Date();
    const dueDate = options?.dueDate || new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const invoiceNumber = generateInvoiceNumber(teamId, now);

    const invoice = await this.create({
      teamId,
      periodId: options?.periodId,
      subscriptionId: options?.subscriptionId,
      invoiceNumber,
      status: InvoiceStatus.DRAFT,
      amount,
      tax: options?.tax || new Decimal(0),
      currency: options?.currency || 'USD',
      dueDate,
      periodStart: options?.periodStart,
      periodEnd: options?.periodEnd,
      metadata: options?.metadata as Record<string, unknown>,
    });

    cacheInvalidator.invalidateBilling(teamId, invoice.id);

    return invoice;
  }

  async markAsPending(invoiceId: string) {
    const invoice = await this.findByIdOrThrow(invoiceId);

    if (invoice.status === InvoiceStatus.PENDING) {
      return invoice;
    }

    validateInvoiceTransition(invoice.status, InvoiceStatus.PENDING);

    const updated = await this.update(invoiceId, {
      status: InvoiceStatus.PENDING,
    });

    cacheInvalidator.invalidateBilling(invoice.teamId, invoiceId);

    return updated;
  }

  async markAsPaid(invoiceId: string, paidAt?: Date) {
    const invoice = await this.findByIdOrThrow(invoiceId);

    if (invoice.status === InvoiceStatus.PAID) {
      return invoice;
    }

    validateInvoiceTransition(invoice.status, InvoiceStatus.PAID);

    const updated = await this.update(invoiceId, {
      status: InvoiceStatus.PAID,
      paidAt: paidAt || new Date(),
    });

    cacheInvalidator.invalidateBilling(invoice.teamId, invoiceId);

    return updated;
  }

  async markAsOverdue(invoiceId: string) {
    const invoice = await this.findByIdOrThrow(invoiceId);

    if (invoice.status === InvoiceStatus.OVERDUE) {
      return invoice;
    }

    const now = new Date();
    if (now <= invoice.dueDate) {
      throw new BillingError('Cannot mark invoice as overdue before due date', {
        dueDate: invoice.dueDate,
        currentDate: now,
      });
    }

    validateInvoiceTransition(invoice.status, InvoiceStatus.OVERDUE);

    const updated = await this.update(invoiceId, {
      status: InvoiceStatus.OVERDUE,
    });

    cacheInvalidator.invalidateBilling(invoice.teamId, invoiceId);

    return updated;
  }

  async cancel(invoiceId: string, reason?: string) {
    const invoice = await this.findByIdOrThrow(invoiceId);

    if (
      invoice.status === InvoiceStatus.CANCELLED ||
      invoice.status === InvoiceStatus.PAID
    ) {
      throw new ConflictError(`Cannot cancel invoice in ${invoice.status} status`, {
        status: invoice.status,
      });
    }

    validateInvoiceTransition(invoice.status, InvoiceStatus.CANCELLED);

    const updated = await this.update(invoiceId, {
      status: InvoiceStatus.CANCELLED,
      cancelledAt: new Date(),
      metadata: {
        ...(invoice.metadata as Record<string, unknown>),
        cancellationReason: reason,
      },
    });

    cacheInvalidator.invalidateBilling(invoice.teamId, invoiceId);

    return updated;
  }

  async getOutstandingInvoices(teamId: string) {
    const cacheKey = buildCacheKey('invoice', 'outstanding', teamId);
    return globalCache.getOrSet(
      cacheKey,
      () => this.findMany(
        {
          teamId,
          status: { in: [InvoiceStatus.PENDING, InvoiceStatus.OVERDUE] },
        },
        { orderBy: { dueDate: 'asc' } }
      ),
      { ttlMs: SHORT_TTL_MS }
    );
  }

  async getOverdueInvoices(teamId?: string) {
    const where: Record<string, unknown> = {
      status: InvoiceStatus.OVERDUE,
    };
    if (teamId) {
      where.teamId = teamId;
    }
    return this.findMany(where as typeof this.findMany extends (a: infer W, b: unknown) => unknown ? W : never, {
      orderBy: { dueDate: 'asc' },
    });
  }

  async getPendingInvoicesDueBefore(date: Date) {
    return this.prisma.invoice.findMany({
      where: {
        status: InvoiceStatus.PENDING,
        dueDate: { lte: date },
      },
      include: {
        team: true,
      },
    });
  }

  async getTotalOutstandingAmount(teamId: string): Promise<Decimal> {
    const invoices = await this.getOutstandingInvoices(teamId);
    return invoices.reduce((sum, inv) => sum.add(inv.amount).add(inv.tax), new Decimal(0));
  }

  async getInvoicesByPeriod(periodId: string) {
    return this.findMany(
      { periodId },
      { orderBy: { createdAt: 'desc' } }
    );
  }

  async getLatestInvoice(teamId: string) {
    const cacheKey = buildCacheKey('invoice', 'latest', teamId);
    return globalCache.getOrSet(
      cacheKey,
      () => this.prisma.invoice.findFirst({
        where: { teamId },
        orderBy: { createdAt: 'desc' },
        include: {
          period: true,
        },
      }),
      { ttlMs: SHORT_TTL_MS }
    );
  }
}
