import prisma from '@/lib/prisma'
import { BadRequestError, NotFoundError } from '@/lib/errors'
import { UsageType, AlertType, AlertStatus } from '@prisma/client'
import { getCurrentMonthRange, isOverLimit, isApproachingLimit } from '@/lib/utils'

export interface CreateUsageEventParams {
  teamId: string
  type: UsageType
  amount?: number
  metadata?: Record<string, any>
}

export interface UpdateUsageEventParams {
  id: string
  amount?: number
  metadata?: Record<string, any>
}

export interface UsageCheckResult {
  currentUsage: number
  totalUsage: number
  isOverHardLimit: boolean
  isApproachingSoftLimit: boolean
  softLimit?: number
  hardLimit: number
}

export const usageService = {
  async validateUsageType(type: string): Promise<UsageType> {
    const validTypes = Object.values(UsageType)
    if (!validTypes.includes(type as UsageType)) {
      throw new BadRequestError(`Invalid usage type. Must be one of: ${validTypes.join(', ')}`)
    }
    return type as UsageType
  },

  async getTeamWithUsageLimits(teamId: string) {
    const team = await prisma.team.findUnique({
      where: { id: teamId },
      include: {
        usageLimits: true,
      },
    })

    if (!team) {
      throw new NotFoundError('Team not found')
    }

    return team
  },

  async getUsageLimits(params?: { teamId?: string; type?: UsageType }) {
    const where: any = {}

    if (params?.teamId) {
      where.teamId = params.teamId
    }

    if (params?.type) {
      where.type = params.type
    }

    return prisma.usageLimit.findMany({
      where,
      include: {
        team: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    })
  },

  async createUsageLimit(params: {
    teamId: string
    type: UsageType
    limit?: number
    softLimit?: number
    hardLimit?: number
  }) {
    await this.getTeamWithUsageLimits(params.teamId)

    const usageLimit = await prisma.usageLimit.create({
      data: {
        teamId: params.teamId,
        type: params.type,
        limit: params.limit ?? params.hardLimit ?? 0,
        softLimit: params.softLimit ?? null,
        hardLimit: params.hardLimit ?? params.limit ?? 0,
      },
      include: {
        team: true,
      },
    })

    return usageLimit
  },

  async updateUsageLimit(params: {
    id: string
    limit?: number
    softLimit?: number
    hardLimit?: number
  }) {
    const existingUsageLimit = await prisma.usageLimit.findUnique({
      where: { id: params.id },
    })

    if (!existingUsageLimit) {
      throw new NotFoundError('Usage Limit not found')
    }

    const usageLimit = await prisma.usageLimit.update({
      where: { id: params.id },
      data: {
        limit: params.limit ?? existingUsageLimit.limit,
        softLimit: params.softLimit ?? existingUsageLimit.softLimit,
        hardLimit: params.hardLimit ?? existingUsageLimit.hardLimit,
      },
      include: {
        team: true,
      },
    })

    return usageLimit
  },

  async deleteUsageLimit(id: string) {
    const existingUsageLimit = await prisma.usageLimit.findUnique({
      where: { id },
    })

    if (!existingUsageLimit) {
      throw new NotFoundError('Usage Limit not found')
    }

    await prisma.usageLimit.delete({
      where: { id },
    })

    return { message: 'Usage Limit deleted successfully' }
  },

  async getUsageEvents(params?: {
    teamId?: string
    type?: UsageType
    startDate?: string
    endDate?: string
  }) {
    const where: any = {}

    if (params?.teamId) {
      where.teamId = params.teamId
    }

    if (params?.type) {
      where.type = params.type
    }

    if (params?.startDate || params?.endDate) {
      where.timestamp = {}
      if (params.startDate) {
        where.timestamp.gte = new Date(params.startDate)
      }
      if (params.endDate) {
        where.timestamp.lte = new Date(params.endDate)
      }
    }

    return prisma.usageEvent.findMany({
      where,
      include: {
        team: true,
      },
      orderBy: {
        timestamp: 'desc',
      },
    })
  },

  async checkUsageLimits(
    teamId: string,
    type: UsageType,
    additionalAmount: number = 0
  ): Promise<UsageCheckResult> {
    const team = await this.getTeamWithUsageLimits(teamId)
    const usageLimit = team.usageLimits.find(limit => limit.type === type)

    if (!usageLimit) {
      return {
        currentUsage: 0,
        totalUsage: additionalAmount,
        isOverHardLimit: false,
        isApproachingSoftLimit: false,
        hardLimit: 0,
      }
    }

    const { start, end } = getCurrentMonthRange()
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

    const currentUsageNum = currentUsage._sum.amount?.toNumber() || 0
    const totalUsage = currentUsageNum + additionalAmount
    const hardLimitNum = usageLimit.hardLimit.toNumber()
    const softLimitNum = usageLimit.softLimit?.toNumber()

    return {
      currentUsage: currentUsageNum,
      totalUsage,
      isOverHardLimit: isOverLimit(totalUsage, hardLimitNum),
      isApproachingSoftLimit: softLimitNum 
        ? isApproachingLimit(totalUsage, softLimitNum) 
        : false,
      softLimit: softLimitNum,
      hardLimit: hardLimitNum,
    }
  },

  async createUsageAlert(
    teamId: string,
    type: UsageType,
    totalUsage: number,
    limit: number,
    alertType: AlertType
  ) {
    const { start, end } = getCurrentMonthRange()
    
    const existingAlert = await prisma.alert.findFirst({
      where: {
        teamId,
        type: alertType,
        status: AlertStatus.UNREAD,
        createdAt: {
          gte: start,
          lte: end,
        },
        AND: [
          {
            metadata: {
              path: ['type'],
              equals: type,
            },
          },
        ],
      },
    })

    if (existingAlert) {
      return null
    }

    const isExceeded = alertType === AlertType.USAGE_EXCEEDED
    const title = isExceeded ? '用量超额提醒' : '用量警告'
    const message = isExceeded
      ? `您的 ${type} 用量已超过限制：已使用 ${totalUsage}，限制为 ${limit}`
      : `您的 ${type} 用量已接近软限制：已使用 ${totalUsage}，软限制为 ${limit}`

    return prisma.alert.create({
      data: {
        teamId,
        type: alertType,
        status: AlertStatus.UNREAD,
        title,
        message,
        metadata: {
          type,
          used: totalUsage,
          limit,
          timestamp: new Date().toISOString(),
        },
      },
    })
  },

  async createUsageEvent(params: CreateUsageEventParams) {
    const { teamId, type, amount = 0, metadata } = params

    const usageType = await this.validateUsageType(type as string)
    const team = await this.getTeamWithUsageLimits(teamId)

    const usageLimit = team.usageLimits.find(limit => limit.type === usageType)

    if (usageLimit) {
      const checkResult = await this.checkUsageLimits(teamId, usageType, amount)

      if (checkResult.isOverHardLimit) {
        await this.createUsageAlert(
          teamId,
          usageType,
          checkResult.totalUsage,
          checkResult.hardLimit,
          AlertType.USAGE_EXCEEDED
        )
      } else if (checkResult.isApproachingSoftLimit && checkResult.softLimit) {
        await this.createUsageAlert(
          teamId,
          usageType,
          checkResult.totalUsage,
          checkResult.softLimit,
          AlertType.USAGE_WARNING
        )
      }
    }

    const usageEvent = await prisma.usageEvent.create({
      data: {
        teamId,
        type: usageType,
        amount,
        metadata: metadata || null,
      },
      include: {
        team: true,
      },
    })

    return usageEvent
  },

  async updateUsageEvent(params: UpdateUsageEventParams) {
    const { id, amount, metadata } = params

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

    return usageEvent
  },

  async deleteUsageEvent(id: string) {
    const existingUsageEvent = await prisma.usageEvent.findUnique({
      where: { id },
    })

    if (!existingUsageEvent) {
      throw new NotFoundError('Usage Event not found')
    }

    await prisma.usageEvent.delete({
      where: { id },
    })

    return { message: 'Usage Event deleted successfully' }
  },

  async getCurrentMonthUsage(teamId: string, type: UsageType): Promise<number> {
    const { start, end } = getCurrentMonthRange()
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

    return currentUsage._sum.amount?.toNumber() || 0
  },
}
