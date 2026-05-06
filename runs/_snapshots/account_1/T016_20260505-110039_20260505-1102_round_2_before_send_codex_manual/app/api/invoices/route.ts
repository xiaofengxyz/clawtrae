import { NextRequest, NextResponse } from 'next/server';
import { createInvoice, getInvoiceById, getInvoiceByNumber, listInvoices, finalizeInvoice, markInvoiceAsPaid, voidInvoice, recordPartialPayment, getOverdueInvoices, getTeamInvoiceSummary, addInvoiceLineItem, type CreateInvoiceInput, type InvoiceLineItem } from '@/lib/invoices';
import { InvoiceStatus } from '@prisma/client';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const teamId = searchParams.get('teamId');
    const invoiceId = searchParams.get('id');
    const invoiceNumber = searchParams.get('number');
    const statusStr = searchParams.get('status');
    const limitStr = searchParams.get('limit');
    const offsetStr = searchParams.get('offset');
    const action = searchParams.get('action');
    const fromStr = searchParams.get('from');
    const toStr = searchParams.get('to');

    if (action === 'overdue') {
      const invoices = await getOverdueInvoices(teamId || undefined);
      return NextResponse.json({ invoices });
    }

    if (action === 'summary' && teamId && fromStr && toStr) {
      const summary = await getTeamInvoiceSummary(
        teamId,
        new Date(fromStr),
        new Date(toStr)
      );
      return NextResponse.json({ summary });
    }

    if (invoiceId) {
      const invoice = await getInvoiceById(invoiceId);
      if (!invoice) {
        return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
      }
      return NextResponse.json({ invoice });
    }

    if (invoiceNumber) {
      const invoice = await getInvoiceByNumber(invoiceNumber);
      if (!invoice) {
        return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
      }
      return NextResponse.json({ invoice });
    }

    if (!teamId) {
      return NextResponse.json(
        { error: 'teamId query parameter is required when not fetching by id or number' },
        { status: 400 }
      );
    }

    let status: InvoiceStatus[] | undefined;
    if (statusStr) {
      status = statusStr.split(',') as InvoiceStatus[];
    }

    const limit = limitStr ? parseInt(limitStr, 10) : undefined;
    const offset = offsetStr ? parseInt(offsetStr, 10) : undefined;

    const invoices = await listInvoices(teamId, { status, limit, offset });
    return NextResponse.json({ invoices });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch invoices', message: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, invoiceId, teamId, subscriptionId, currency, lineItems, tax, dueDate, periodStart, periodEnd, metadata, amount, item } = body;

    if (action === 'finalize' && invoiceId) {
      const invoice = await finalizeInvoice(invoiceId);
      return NextResponse.json({ invoice });
    }

    if (action === 'mark_paid' && invoiceId) {
      const invoice = await markInvoiceAsPaid(invoiceId);
      return NextResponse.json({ invoice });
    }

    if (action === 'void' && invoiceId) {
      const invoice = await voidInvoice(invoiceId);
      return NextResponse.json({ invoice });
    }

    if (action === 'partial_payment' && invoiceId && amount !== undefined) {
      const invoice = await recordPartialPayment(invoiceId, Number(amount));
      return NextResponse.json({ invoice });
    }

    if (action === 'add_item' && invoiceId && item) {
      const invoice = await addInvoiceLineItem(invoiceId, item as InvoiceLineItem);
      return NextResponse.json({ invoice });
    }

    if (!teamId || !lineItems || !Array.isArray(lineItems)) {
      return NextResponse.json(
        { error: 'teamId and lineItems array are required for creating invoice' },
        { status: 400 }
      );
    }

    const input: CreateInvoiceInput = {
      teamId,
      subscriptionId,
      currency,
      lineItems: lineItems as InvoiceLineItem[],
      tax: tax ? Number(tax) : undefined,
      dueDate: dueDate ? new Date(dueDate) : undefined,
      periodStart: periodStart ? new Date(periodStart) : undefined,
      periodEnd: periodEnd ? new Date(periodEnd) : undefined,
      metadata,
    };

    const invoice = await createInvoice(input);
    return NextResponse.json({ invoice }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to process invoice', message: (error as Error).message },
      { status: 500 }
    );
  }
}
