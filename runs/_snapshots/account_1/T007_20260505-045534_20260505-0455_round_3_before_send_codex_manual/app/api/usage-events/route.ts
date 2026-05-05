import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { handleApiError, BadRequestError, NotFoundError } from '@/lib/errors'
import { UsageType, AlertType, AlertStatus } from '@prisma/client'
import { getCurrentMonthRange, isOverLimit, isApproachingLimit } from '@/lib/utils'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const teamId = searchParams.get('teamId')
    const type = searchParams.get('type')
    const startDate = searchParams.get('startDate')
    const endDate = searchParams.get('endDate')

    const where: any = {}

    if (teamId) {
      where.teamId = teamId
    }

    if (type) {
      where.type = type as UsageType
    }

    if (startDate || endDate) {
      where.timestamp = {}
      if (startDate) {
        where.timestamp.gte = new Date(startDate)
      }
      if (endDate) {
        where.timestamp.lte = new Date(endDate)
      }
    }

    const usageEvents = await prisma.usageEvent.findMany({
      where,
      include: {
        team: true,
      },
      orderBy: {
        timestamp: 'desc',
      },
    })

    return NextResponse.json(usageEvents)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { teamId, type, amount, metadata } = body

    if (!teamId || !type) {
      throw new BadRequestError('Team ID and Usage Type are required')
    }

    const validTypes = Object.values(UsageType)
    if (!validTypes.includes(type as UsageType)) {
      throw new BadRequestError(`Invalid usage type. Must be one of: ${validTypes.join(', ')}`)
    }

    const team = await prisma.team.findUnique({
      where: { id: teamId },
      include: {
        usageLimits: true,
      },
    })

    if (!team) {
      throw new NotFoundError('Team not found')
    }

    const usageLimit = team.usageLimits.find(limit => limit.type === type as UsageType)

    if (usageLimit) {
      const { start, end } = getCurrentMonthRange()
      const currentUsage = await prisma.usageEvent.aggregate({
        where: {
          teamId,
          type: type as UsageType,
          timestamp: {
            gte: start,
            lte: end,
          },
        },
        _sum: {
          amount: true,
        },
      })

      const totalUsage = (currentUsage._sum.amount?.toNumber() || 0) + (amount || 0)

      if (isOverLimit(totalUsage, usageLimit.hardLimit.toNumber())) {
        await prisma.alert.create({
          data: {
            teamId,
            type: AlertType.USAGE_EXCEEDED,
            status: AlertStatus.UNREAD,
            title: '用量超额提醒',
            message: `您的 ${type} 用量已超过限制：已使用 ${totalUsage}，限制为 ${usageLimit.hardLimit}`,
            metadata: {
              type,
              used: totalUsage,
              limit: usageLimit.hardLimit,
              timestamp: new Date().toISOString(),
            },
          },
        })
      } else if (usageLimit.softLimit && isApproachingLimit(totalUsage, usageLimit.softLimit.toNumber())) {
        await prisma.alert.create({
          data: {
            teamId,
            type: AlertType.USAGE_WARNING,
            status: AlertStatus.UNREAD,
            title: '用量警告',
            message: `您的 ${type} 用量已接近软限制：已使用 ${totalUsage}，软限制为 ${usageLimit.softLimit}`,
            metadata: {
              type,
              used: totalUsage,
              limit: usageLimit.softLimit,
              timestamp: new Date().toISOString(),
            },
          },
        })
      }
    }

    const usageEvent = await prisma.usageEvent.create({
      data: {
        teamId,
        type: type as UsageType,
        amount: amount || 0,
        metadata: metadata || null,
      },
      include: {
        team: true,
      },
    })

    return NextResponse.json(usageEvent, { status: 201 })
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json()
    const { id, amount, metadata } = body

    if (!id) {
      throw new BadRequestError('Usage Event ID is required')
    }

    const existingUsageEvent = await prisma.usageEvent.findUnique({
      where: { id },
    })

    if (!existingUsageEvent) {
      throw new NotFoundError('Usage Event not found')
    }

    const usageEvent = await prisma.usageEvent.update({
      where: { id },
      data: {
        amount: amount ?? existingUsageEvent.amount,
        metadata: metadata ?? existingUsageEvent.metadata,
      },
      include: {
        team: true,
      },
    })

    return NextResponse.json(usageEvent)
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
      throw new BadRequestError('Usage Event ID is required')
    }

    const existingUsageEvent = await prisma.usageEvent.findUnique({
      where: { id },
    })

    if (!existingUsageEvent) {
      throw new NotFoundError('Usage Event not found')
    }

    await prisma.usageEvent.delete({
      where: { id },
    })

    return NextResponse.json({ message: 'Usage Event deleted successfully' })
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
