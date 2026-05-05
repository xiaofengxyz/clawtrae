import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { handleApiError, BadRequestError, NotFoundError } from '@/lib/errors'
import { UsageType, SubscriptionStatus } from '@prisma/client'
import { getCurrentMonthRange, getNextBillingDate, formatCurrency, calculateUsagePercentage } from '@/lib/utils'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const teamId = searchParams.get('teamId')

    if (!teamId) {
      throw new BadRequestError('Team ID is required')
    }

    const team = await prisma.team.findUnique({
      where: { id: teamId },
      include: {
        subscriptions: {
          where: { status: SubscriptionStatus.ACTIVE },
          include: {
            plan: true,
          },
        },
        usageLimits: true,
      },
    })

    if (!team) {
      throw new NotFoundError('Team not found')
    }

    const { start, end } = getCurrentMonthRange()
    const nextBillingDate = getNextBillingDate(start)

    const usageEstimates = []
    let totalEstimatedAmount = 0

    for (const subscription of team.subscriptions) {
      const plan = subscription.plan
      const basePrice = plan.price.toNumber()
      totalEstimatedAmount += basePrice

      const planLimits = plan.limits as Record<string, any>

      for (const type of Object.values(UsageType)) {
        const currentUsage = await prisma.usageEvent.aggregate({
          where: {
            teamId,
            type,
            timestamp: {
              gte: start,
              lte: end,
            },
          },
          _sum: {
            amount: true,
          },
        })

        const used = currentUsage._sum.amount?.toNumber() || 0
        const planLimit = planLimits[type]
        const teamLimit = team.usageLimits.find(limit => limit.type === type)

        let limit = 0
        let softLimit = null
        let hardLimit = 0

        if (planLimit) {
          limit = planLimit.hardLimit || 0
          softLimit = planLimit.softLimit || null
          hardLimit = planLimit.hardLimit || 0
        }

        if (teamLimit) {
          limit = teamLimit.hardLimit.toNumber()
          softLimit = teamLimit.softLimit?.toNumber() || null
          hardLimit = teamLimit.hardLimit.toNumber()
        }

        const usagePercentage = calculateUsagePercentage(used, limit)

        let overage = 0
        let overageCost = 0
        if (used > limit && limit > 0) {
          overage = used - limit
          overageCost = calculateOverageCost(type, overage)
          totalEstimatedAmount += overageCost
        }

        usageEstimates.push({
          type,
          used,
          limit,
          softLimit,
          hardLimit,
          usagePercentage,
          overage,
          overageCost,
          formattedOverageCost: formatCurrency(overageCost, plan.currency),
        })
      }
    }

    const estimate = {
      teamId,
      teamName: team.name,
      billingPeriod: {
        start,
        end,
        nextBillingDate,
      },
      subscriptions: team.subscriptions.map(sub => ({
        id: sub.id,
        planId: sub.planId,
        planName: sub.plan.name,
        planType: sub.plan.type,
        basePrice: sub.plan.price.toNumber(),
        formattedBasePrice: formatCurrency(sub.plan.price.toNumber(), sub.plan.currency),
      })),
      usageEstimates,
      totalEstimatedAmount,
      formattedTotalEstimatedAmount: formatCurrency(totalEstimatedAmount, 'USD'),
      generatedAt: new Date(),
    }

    return NextResponse.json(estimate)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

function calculateOverageCost(type: UsageType, overage: number): number {
  const overageRates: Record<UsageType, number> = {
    [UsageType.API_CALLS]: 0.01,
    [UsageType.STORAGE]: 0.05,
    [UsageType.USERS]: 10.0,
    [UsageType.BANDWIDTH]: 0.1,
  }

  return overage * (overageRates[type] || 0)
}
