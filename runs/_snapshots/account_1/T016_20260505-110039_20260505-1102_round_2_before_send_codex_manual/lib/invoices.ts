import { prisma } from './prisma';
import { Invoice, InvoiceItem, InvoiceStatus, UsageMetric } from '@prisma/client';

export interface InvoiceLineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  currency?: string;
  metric?: UsageMetric;
  periodStart?: Date;
  periodEnd?: Date;
  metadata?: Record<string, unknown>;
}

export interface CreateInvoiceInput {
  teamId: string;
  subscriptionId?: string;
  currency?: string;
  lineItems: InvoiceLineItem[];
  tax?: number;
  dueDate?: Date;
  periodStart?: Date;
  periodEnd?: Date;
  metadata?: Record<string, unknown>;
}

function generateInvoiceNumber(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const random = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `INV-${year}${month}-${random}`;
}

export async function createInvoice(
  input: CreateInvoiceInput
): Promise<Invoice & { items: InvoiceItem[] }> {
  const subtotal = input.lineItems.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice,
    0
  );
  const tax = input.tax || 0;
  const total = subtotal + tax;

  const invoice = await prisma.$transaction(async (tx) => {
    const createdInvoice = await tx.invoice.create({
      data: {
        teamId: input.teamId,
        subscriptionId: input.subscriptionId,
        invoiceNumber: generateInvoiceNumber(),
        status: InvoiceStatus.DRAFT,
        currency: input.currency || 'CNY',
        subtotal,
        tax,
        total,
        amountPaid: 0,
        amountDue: total,
        dueDate: input.dueDate,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        metadata: input.metadata || {},
      },
    });

    const items = await tx.invoiceItem.createMany({
      data: input.lineItems.map(item => ({
        invoiceId: createdInvoice.id,
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        amount: item.quantity * item.unitPrice,
        currency: item.currency || 'CNY',
        metric: item.metric,
        periodStart: item.periodStart,
        periodEnd: item.periodEnd,
        metadata: item.metadata || {},
      })),
    });

    return {
      ...createdInvoice,
      items: await tx.invoiceItem.findMany({
        where: { invoiceId: createdInvoice.id },
      }),
    };
  });

  return invoice;
}

export async function getInvoiceById(
  id: string
): Promise<(Invoice & { items: InvoiceItem[] }) | null> {
  return prisma.invoice.findUnique({
    where: { id },
    include: { items: true },
  });
}

export async function getInvoiceByNumber(
  invoiceNumber: string
): Promise<(Invoice & { items: InvoiceItem[] }) | null> {
  return prisma.invoice.findUnique({
    where: { invoiceNumber },
    include: { items: true },
  });
}

export async function listInvoices(
  teamId: string,
  options?: {
    status?: InvoiceStatus[];
    limit?: number;
    offset?: number;
  }
): Promise<(Invoice & { items: InvoiceItem[] })[]> {
  return prisma.invoice.findMany({
    where: {
      teamId,
      status: options?.status ? { in: options.status } : undefined,
    },
    include: { items: true },
    orderBy: { createdAt: 'desc' },
    take: options?.limit || 50,
    skip: options?.offset || 0,
  });
}

export async function finalizeInvoice(
  invoiceId: string
): Promise<Invoice & { items: InvoiceItem[] }> {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
  });

  if (!invoice) {
    throw new Error('Invoice not found');
  }

  if (invoice.status !== InvoiceStatus.DRAFT) {
    throw new Error('Only draft invoices can be finalized');
  }

  const dueDate = invoice.dueDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  return prisma.invoice.update({
    where: { id: invoiceId },
    data: {
      status: InvoiceStatus.OPEN,
      dueDate,
      updatedAt: new Date(),
    },
    include: { items: true },
  });
}

export async function markInvoiceAsPaid(
  invoiceId: string,
  paidAt?: Date
): Promise<Invoice & { items: InvoiceItem[] }> {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
  });

  if (!invoice) {
    throw new Error('Invoice not found');
  }

  if (invoice.status === InvoiceStatus.PAID) {
    return prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: { items: true },
    }) as Promise<Invoice & { items: InvoiceItem[] }>;
  }

  const now = paidAt || new Date();

  return prisma.invoice.update({
    where: { id: invoiceId },
    data: {
      status: InvoiceStatus.PAID,
      amountPaid: invoice.total,
      amountDue: 0,
      paidAt: now,
      updatedAt: now,
    },
    include: { items: true },
  });
}

export async function voidInvoice(
  invoiceId: string
): Promise<Invoice & { items: InvoiceItem[] }> {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
  });

  if (!invoice) {
    throw new Error('Invoice not found');
  }

  if (invoice.status === InvoiceStatus.PAID || invoice.status === InvoiceStatus.VOID) {
    throw new Error('Cannot void paid or already voided invoices');
  }

  return prisma.invoice.update({
    where: { id: invoiceId },
    data: {
      status: InvoiceStatus.VOID,
      amountDue: 0,
      updatedAt: new Date(),
    },
    include: { items: true },
  });
}

export async function recordPartialPayment(
  invoiceId: string,
  amount: number,
  paidAt?: Date
): Promise<Invoice & { items: InvoiceItem[] }> {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
  });

  if (!invoice) {
    throw new Error('Invoice not found');
  }

  if (invoice.status === InvoiceStatus.VOID) {
    throw new Error('Cannot record payment for voided invoice');
  }

  const now = paidAt || new Date();
  const newAmountPaid = invoice.amountPaid.toNumber() + amount;
  const newAmountDue = Math.max(0, invoice.total.toNumber() - newAmountPaid);
  const newStatus = newAmountDue <= 0 ? InvoiceStatus.PAID : invoice.status;

  return prisma.invoice.update({
    where: { id: invoiceId },
    data: {
      status: newStatus,
      amountPaid: newAmountPaid,
      amountDue: newAmountDue,
      paidAt: newStatus === InvoiceStatus.PAID ? now : invoice.paidAt,
      updatedAt: now,
    },
    include: { items: true },
  });
}

export async function getOverdueInvoices(
  teamId?: string
): Promise<(Invoice & { items: InvoiceItem[] })[]> {
  const now = new Date();
  return prisma.invoice.findMany({
    where: {
      teamId,
      status: InvoiceStatus.OPEN,
      dueDate: {
        lt: now,
      },
    },
    include: { items: true },
    orderBy: { dueDate: 'asc' },
  });
}

export async function getTeamInvoiceSummary(
  teamId: string,
  from: Date,
  to: Date
): Promise<{
  totalInvoices: number;
  totalAmount: number;
  totalPaid: number;
  totalDue: number;
  byStatus: { status: InvoiceStatus; count: number; amount: number }[];
}> {
  const invoices = await prisma.invoice.findMany({
    where: {
      teamId,
      createdAt: {
        gte: from,
        lte: to,
      },
    },
  });

  const byStatus = new Map<InvoiceStatus, { count: number; amount: number }>();

  for (const invoice of invoices) {
    const existing = byStatus.get(invoice.status);
    if (existing) {
      existing.count += 1;
      existing.amount += invoice.total.toNumber();
    } else {
      byStatus.set(invoice.status, {
        count: 1,
        amount: invoice.total.toNumber(),
      });
    }
  }

  return {
    totalInvoices: invoices.length,
    totalAmount: invoices.reduce((sum, inv) => sum + inv.total.toNumber(), 0),
    totalPaid: invoices.reduce((sum, inv) => sum + inv.amountPaid.toNumber(), 0),
    totalDue: invoices.reduce((sum, inv) => sum + inv.amountDue.toNumber(), 0),
    byStatus: Array.from(byStatus.entries()).map(([status, data]) => ({
      status,
      count: data.count,
      amount: data.amount,
    })),
  };
}

export async function addInvoiceLineItem(
  invoiceId: string,
  item: InvoiceLineItem
): Promise<Invoice & { items: InvoiceItem[] }> {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
  });

  if (!invoice) {
    throw new Error('Invoice not found');
  }

  if (invoice.status !== InvoiceStatus.DRAFT) {
    throw new Error('Cannot add items to non-draft invoice');
  }

  const lineItemAmount = item.quantity * item.unitPrice;
  const newSubtotal = invoice.subtotal.toNumber() + lineItemAmount;
  const newTotal = newSubtotal + invoice.tax.toNumber();

  return prisma.$transaction(async (tx) => {
    await tx.invoiceItem.create({
      data: {
        invoiceId,
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        amount: lineItemAmount,
        currency: item.currency || 'CNY',
        metric: item.metric,
        periodStart: item.periodStart,
        periodEnd: item.periodEnd,
        metadata: item.metadata || {},
      },
    });

    return tx.invoice.update({
      where: { id: invoiceId },
      data: {
        subtotal: newSubtotal,
        total: newTotal,
        amountDue: newTotal - invoice.amountPaid.toNumber(),
        updatedAt: new Date(),
      },
      include: { items: true },
    });
  });
}
