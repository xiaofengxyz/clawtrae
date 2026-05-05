import prisma from '@/lib/prisma'
import { BadRequestError, NotFoundError } from '@/lib/errors'
import { SubscriptionStatus, PlanType } from '@prisma/client'

export interface CreateSubscriptionParams {
  teamId: string
  planId: string
  startDate?: string
  endDate?: string
  status?: SubscriptionStatus
}

export const subscriptionService = {
  async validatePlanType(type: string): Promise<PlanType> {
    const validTypes = Object.values(PlanType)
    if (!validTypes.includes(type as PlanType)) {
      throw new BadRequestError(`Invalid plan type. Must be one of: ${validTypes.join(', ')}`)
    }
    return type as PlanType
  },

  async getTeam(teamId: string) {
    const team = await prisma.team.findUnique({
      where: { id: teamId },
    })

    if (!team) {
      throw new NotFoundError('Team not found')
    }

    return team
  },

  async getPlan(planId: string) {
    const plan = await prisma.plan.findUnique({
      where: { id: planId },
    })

    if (!plan) {
      throw new NotFoundError('Plan not found')
    }

    return plan
  },

  async getSubscriptions(params?: { teamId?: string; status?: SubscriptionStatus }) {
    const where: any = {}

    if (params?.teamId) {
      where.teamId = params.teamId
    }

    if (params?.status) {
      where.status = params.status
    }

    return prisma.subscription.findMany({
      where,
      include: {
        team: true,
        plan: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    })
  },

  async getPlans() {
    return prisma.plan.findMany({
      include: {
        subscriptions: true,
      },
      orderBy: {
        price: 'asc',
      },
    })
  },

  async createPlan(params: {
    name: string
    type: PlanType
    description?: string
    price?: number
    currency?: string
    features?: string[]
    limits?: Record<string, any>
  }) {
    await this.validatePlanType(params.type as string)

    const plan = await prisma.plan.create({
      data: {
        name: params.name,
        type: params.type,
        description: params.description || null,
        price: params.price || 0,
        currency: params.currency || 'USD',
        features: params.features || [],
        limits: params.limits || {},
      },
    })

    return plan
  },

  async createSubscription(params: CreateSubscriptionParams) {
    const { teamId, planId, startDate, endDate, status } = params

    await this.getTeam(teamId)
    const plan = await this.getPlan(planId)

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
        limit: (limits as any).hardLimit || 0,
        softLimit: (limits as any).softLimit || null,
        hardLimit: (limits as any).hardLimit || 0,
      })),
      skipDuplicates: true,
    })

    return subscription
  },

  async getTeamWithActiveSubscriptions(teamId: string) {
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

    return team
  },
}
