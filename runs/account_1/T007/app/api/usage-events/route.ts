import { NextRequest, NextResponse } from 'next/server'
import { handleApiError } from '@/lib/errors'
import { UsageType } from '@prisma/client'
import { usageService } from '@/lib/services/usageService'
import { permissionService } from '@/lib/services/permissionService'
import { createSuccessResponse, createErrorResponse } from '@/lib/apiResponse'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const teamId = searchParams.get('teamId')
    const type = searchParams.get('type')
    const startDate = searchParams.get('startDate')
    const endDate = searchParams.get('endDate')

    const userContext = permissionService.extractUserContext(request)
    
    if (teamId) {
      permissionService.checkTeamAccess(userContext, teamId)
    }

    const params: {
      teamId?: string
      type?: UsageType
      startDate?: string
      endDate?: string
    } = {}

    if (teamId) {
      params.teamId = teamId
    }

    if (type) {
      params.type = type as UsageType
    }

    if (startDate) {
      params.startDate = startDate
    }

    if (endDate) {
      params.endDate = endDate
    }

    const usageEvents = await usageService.getUsageEvents(params)

    if (!userContext.isAdmin && usageEvents.length > 0) {
      const eventTeamIds = [...new Set(usageEvents.map(e => e.teamId))]
      permissionService.checkAnyTeamAccess(userContext, eventTeamIds)
    }

    return createSuccessResponse(usageEvents)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return createErrorResponse(message, status)
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { teamId, type, amount, metadata } = body

    if (!teamId || !type) {
      return createErrorResponse('Team ID and Usage Type are required', 400)
    }

    await permissionService.validateTeamAccess(request, teamId)

    const usageEvent = await usageService.createUsageEvent({
      teamId,
      type: type as UsageType,
      amount,
      metadata,
    })

    return createSuccessResponse(usageEvent, 201)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return createErrorResponse(message, status)
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json()
    const { id, amount, metadata } = body

    if (!id) {
      return createErrorResponse('Usage Event ID is required', 400)
    }

    const userContext = permissionService.extractUserContext(request)

    const existingEvents = await usageService.getUsageEvents()
    const event = existingEvents.find(e => e.id === id)
    
    if (event) {
      permissionService.checkTeamAccess(userContext, event.teamId)
    }

    const usageEvent = await usageService.updateUsageEvent({
      id,
      amount,
      metadata,
    })

    return createSuccessResponse(usageEvent)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return createErrorResponse(message, status)
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')

    if (!id) {
      return createErrorResponse('Usage Event ID is required', 400)
    }

    const userContext = permissionService.extractUserContext(request)

    const existingEvents = await usageService.getUsageEvents()
    const event = existingEvents.find(e => e.id === id)
    
    if (event) {
      permissionService.checkTeamAccess(userContext, event.teamId)
    }

    const result = await usageService.deleteUsageEvent(id)

    return createSuccessResponse(result)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return createErrorResponse(message, status)
  }
}
