import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { handleApiError, BadRequestError, NotFoundError } from '@/lib/errors'
import { AlertType, AlertStatus } from '@prisma/client'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const teamId = searchParams.get('teamId')
    const type = searchParams.get('type')
    const status = searchParams.get('status')

    const where: any = {}

    if (teamId) {
      where.teamId = teamId
    }

    if (type) {
      where.type = type as AlertType
    }

    if (status) {
      where.status = status as AlertStatus
    }

    const alerts = await prisma.alert.findMany({
      where,
      include: {
        team: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    })

    return NextResponse.json(alerts)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { teamId, type, status, title, message, metadata } = body

    if (!teamId || !type || !title || !message) {
      throw new BadRequestError('Team ID, type, title, and message are required')
    }

    const validTypes = Object.values(AlertType)
    if (!validTypes.includes(type as AlertType)) {
      throw new BadRequestError(`Invalid alert type. Must be one of: ${validTypes.join(', ')}`)
    }

    const team = await prisma.team.findUnique({
      where: { id: teamId },
    })

    if (!team) {
      throw new NotFoundError('Team not found')
    }

    const alert = await prisma.alert.create({
      data: {
        teamId,
        type: type as AlertType,
        status: status || AlertStatus.UNREAD,
        title,
        message,
        metadata: metadata || null,
      },
      include: {
        team: true,
      },
    })

    return NextResponse.json(alert, { status: 201 })
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json()
    const { id, status } = body

    if (!id) {
      throw new BadRequestError('Alert ID is required')
    }

    const existingAlert = await prisma.alert.findUnique({
      where: { id },
    })

    if (!existingAlert) {
      throw new NotFoundError('Alert not found')
    }

    const validStatuses = Object.values(AlertStatus)
    if (status && !validStatuses.includes(status as AlertStatus)) {
      throw new BadRequestError(`Invalid alert status. Must be one of: ${validStatuses.join(', ')}`)
    }

    const alert = await prisma.alert.update({
      where: { id },
      data: {
        status: status ?? existingAlert.status,
      },
      include: {
        team: true,
      },
    })

    return NextResponse.json(alert)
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
      throw new BadRequestError('Alert ID is required')
    }

    const existingAlert = await prisma.alert.findUnique({
      where: { id },
    })

    if (!existingAlert) {
      throw new NotFoundError('Alert not found')
    }

    await prisma.alert.delete({
      where: { id },
    })

    return NextResponse.json({ message: 'Alert deleted successfully' })
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
