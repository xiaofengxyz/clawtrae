import prisma from '@/lib/prisma'
import { BadRequestError } from '@/lib/errors'
import { UsageType } from '@prisma/client'
import { getCurrentMonthRange, getNextBillingDate, formatCurrency, calculateUsagePercentage } from '@/lib/utils'
import { usageService } from './usageService'
import { subscriptionService } from './subscriptionService'

const overageRates: Record<UsageType, number> = {
  [UsageType.API_CALLS]: 0.01,
  [UsageType.STORAGE]: 0.05,
  [UsageType.USERS]: 10.0,
  [UsageType.BANDWIDTH]: 0.1,
}

function calculateOverageCost(type: UsageType, overage: number): number {
  return overage * (overageRates[type] || 0)
}

export const invoiceService = {
  async getInvoiceEstimate(teamId: string) {
    if (!teamId) {
      throw new BadRequestError('Team ID is required')
    }

    const team = await subscriptionService.getTeamWithActiveSubscriptions(teamId)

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
        const used = await usageService.getCurrentMonthUsage(teamId, type)
        const planLimit = planLimits[type]
        const teamLimit = team.usageLimits.find(limit => limit.type === type)

        let limit = 0
        let softLimit: number | null = null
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

    return estimate
  },
}
