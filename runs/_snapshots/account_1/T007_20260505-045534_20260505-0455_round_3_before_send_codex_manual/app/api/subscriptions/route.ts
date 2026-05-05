import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { handleApiError, BadRequestError, NotFoundError } from '@/lib/errors'
import { SubscriptionStatus } from '@prisma/client'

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
      where.status = status as SubscriptionStatus
    }

    const subscriptions = await prisma.subscription.findMany({
      where,
      include: {
        team: true,
        plan: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    })

    return NextResponse.json(subscriptions)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { teamId, planId, startDate, endDate, status } = body

    if (!teamId || !planId) {
      throw new BadRequestError('Team ID and Plan ID are required')
    }

    const team = await prisma.team.findUnique({
      where: { id: teamId },
    })

    if (!team) {
      throw new NotFoundError('Team not found')
    }

    const plan = await prisma.plan.findUnique({
      where: { id: planId },
    })

    if (!plan) {
      throw new NotFoundError('Plan not found')
    }

    const subscription = await prisma.subscription.create({
      data: {
        teamId,
        planId,
        status: status || SubscriptionStatus.ACTIVE,
        startDate: startDate ? new Date(startDate) : new Date(),
        endDate: endDate ? new Date(endDate) : null,
      },
      include: {
        team: true,
        plan: true,
      },
    })

    await prisma.usageLimit.createMany({
      data: Object.entries(plan.limits as Record<string, any>).map(([type, limits]) => ({
        teamId,
        type: type as any,
        limit: limits.hardLimit || 0,
        softLimit: limits.softLimit || null,
        hardLimit: limits.hardLimit || 0,
      })),
      skipDuplicates: true,
    })

    return NextResponse.json(subscription, { status: 201 })
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
