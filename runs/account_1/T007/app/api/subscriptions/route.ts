import { NextRequest, NextResponse } from 'next/server'
import { handleApiError } from '@/lib/errors'
import { SubscriptionStatus } from '@prisma/client'
import { subscriptionService } from '@/lib/services/subscriptionService'
import { permissionService } from '@/lib/services/permissionService'
import { createSuccessResponse, createErrorResponse } from '@/lib/apiResponse'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const teamId = searchParams.get('teamId')
    const status = searchParams.get('status')

    const userContext = permissionService.extractUserContext(request)
    
    if (teamId) {
      permissionService.checkTeamAccess(userContext, teamId)
    }

    const params: {
      teamId?: string
      status?: SubscriptionStatus
    } = {}

    if (teamId) {
      params.teamId = teamId
    }

    if (status) {
      params.status = status as SubscriptionStatus
    }

    const subscriptions = await subscriptionService.getSubscriptions(params)

    if (!userContext.isAdmin && subscriptions.length > 0) {
      const subTeamIds = [...new Set(subscriptions.map(s => s.teamId))]
      permissionService.checkAnyTeamAccess(userContext, subTeamIds)
    }

    return createSuccessResponse(subscriptions)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return createErrorResponse(message, status)
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { teamId, planId, startDate, endDate, status } = body

    if (!teamId || !planId) {
      return createErrorResponse('Team ID and Plan ID are required', 400)
    }

    await permissionService.validateTeamAccess(request, teamId)

    const subscription = await subscriptionService.createSubscription({
      teamId,
      planId,
      startDate,
      endDate,
      status: status as SubscriptionStatus,
    })

    return createSuccessResponse(subscription, 201)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return createErrorResponse(message, status)
  }
}
