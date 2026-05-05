import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { handleApiError, BadRequestError, NotFoundError } from '@/lib/errors'
import { InvoiceStatus } from '@prisma/client'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const teamId = searchParams.get('teamId')
    const status = searchParams.get('status')

    const where: any = {}

    if (teamId) {
      where.teamId = teamId
    }

    if (status) {
      where.status = status as InvoiceStatus
    }

    const invoices = await prisma.invoice.findMany({
      where,
      include: {
        team: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    })

    return NextResponse.json(invoices)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { teamId, status, amount, currency, dueDate, periodStart, periodEnd, metadata } = body

    if (!teamId || !periodStart || !periodEnd) {
      throw new BadRequestError('Team ID, period start and end are required')
    }

    const team = await prisma.team.findUnique({
      where: { id: teamId },
    })

    if (!team) {
      throw new NotFoundError('Team not found')
    }

    const invoice = await prisma.invoice.create({
      data: {
        teamId,
        status: status || InvoiceStatus.DRAFT,
        amount: amount || 0,
        currency: currency || 'USD',
        dueDate: dueDate ? new Date(dueDate) : null,
        periodStart: new Date(periodStart),
        periodEnd: new Date(periodEnd),
        metadata: metadata || null,
      },
      include: {
        team: true,
      },
    })

    return NextResponse.json(invoice, { status: 201 })
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json()
    const { id, status, amount, currency, dueDate, paidAt, metadata } = body

    if (!id) {
      throw new BadRequestError('Invoice ID is required')
    }

    const existingInvoice = await prisma.invoice.findUnique({
      where: { id },
    })

    if (!existingInvoice) {
      throw new NotFoundError('Invoice not found')
    }

    const invoice = await prisma.invoice.update({
      where: { id },
      data: {
        status: status ?? existingInvoice.status,
        amount: amount ?? existingInvoice.amount,
        currency: currency ?? existingInvoice.currency,
        dueDate: dueDate ? new Date(dueDate) : existingInvoice.dueDate,
        paidAt: paidAt ? new Date(paidAt) : existingInvoice.paidAt,
        metadata: metadata ?? existingInvoice.metadata,
      },
      include: {
        team: true,
      },
    })

    return NextResponse.json(invoice)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')

    if (!id) {
      throw new BadRequestError('Invoice ID is required')
    }

    const existingInvoice = await prisma.invoice.findUnique({
      where: { id },
    })

    if (!existingInvoice) {
      throw new NotFoundError('Invoice not found')
    }

    await prisma.invoice.delete({
      where: { id },
    })

    return NextResponse.json({ message: 'Invoice deleted successfully' })
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
