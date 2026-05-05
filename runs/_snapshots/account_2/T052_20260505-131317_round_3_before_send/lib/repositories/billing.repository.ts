import { PrismaClient, Invoice, InvoiceStatus } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { BaseRepository } from './base.repository';
import { NotFoundError, BillingError, ConflictError } from '../errors';
import { generateInvoiceNumber } from '../utils';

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
    return this.findOne({ invoiceNumber });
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

    return this.create({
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
  }

  async markAsPending(invoiceId: string) {
    const invoice = await this.findByIdOrThrow(invoiceId);

    if (invoice.status !== InvoiceStatus.DRAFT) {
      throw new BillingError(`Cannot mark invoice as pending from ${invoice.status} status`, {
        currentStatus: invoice.status,
      });
    }

    return this.update(invoiceId, {
      status: InvoiceStatus.PENDING,
    });
  }

  async markAsPaid(invoiceId: string, paidAt?: Date) {
    const invoice = await this.findByIdOrThrow(invoiceId);

    if (invoice.status === InvoiceStatus.PAID) {
      return invoice;
    }

    if (
      invoice.status !== InvoiceStatus.PENDING &&
      invoice.status !== InvoiceStatus.OVERDUE
    ) {
      throw new BillingError(`Cannot mark invoice as paid from ${invoice.status} status`, {
        currentStatus: invoice.status,
      });
    }

    return this.update(invoiceId, {
      status: InvoiceStatus.PAID,
      paidAt: paidAt || new Date(),
    });
  }

  async markAsOverdue(invoiceId: string) {
    const invoice = await this.findByIdOrThrow(invoiceId);

    if (invoice.status === InvoiceStatus.OVERDUE) {
      return invoice;
    }

    if (invoice.status !== InvoiceStatus.PENDING) {
      throw new BillingError(`Cannot mark invoice as overdue from ${invoice.status} status`, {
        currentStatus: invoice.status,
      });
    }

    const now = new Date();
    if (now <= invoice.dueDate) {
      throw new BillingError('Cannot mark invoice as overdue before due date', {
        dueDate: invoice.dueDate,
        currentDate: now,
      });
    }

    return this.update(invoiceId, {
      status: InvoiceStatus.OVERDUE,
    });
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

    return this.update(invoiceId, {
      status: InvoiceStatus.CANCELLED,
      cancelledAt: new Date(),
      metadata: {
        ...(invoice.metadata as Record<string, unknown>),
        cancellationReason: reason,
      },
    });
  }

  async getOutstandingInvoices(teamId: string) {
    return this.findMany(
      {
        teamId,
        status: { in: [InvoiceStatus.PENDING, InvoiceStatus.OVERDUE] },
      },
      { orderBy: { dueDate: 'asc' } }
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
    return this.prisma.invoice.findFirst({
      where: { teamId },
      orderBy: { createdAt: 'desc' },
      include: {
        period: true,
      },
    });
  }
}
