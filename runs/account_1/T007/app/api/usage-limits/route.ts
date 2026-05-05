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

    const userContext = permissionService.extractUserContext(request)
    
    if (teamId) {
      permissionService.checkTeamAccess(userContext, teamId)
    }

    const params: {
      teamId?: string
      type?: UsageType
    } = {}

    if (teamId) {
      params.teamId = teamId
    }

    if (type) {
      params.type = type as UsageType
    }

    const usageLimits = await usageService.getUsageLimits(params)

    if (!userContext.isAdmin && usageLimits.length > 0) {
      const limitTeamIds = [...new Set(usageLimits.map(l => l.teamId))]
      permissionService.checkAnyTeamAccess(userContext, limitTeamIds)
    }

    return createSuccessResponse(usageLimits)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return createErrorResponse(message, status)
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { teamId, type, limit, softLimit, hardLimit } = body

    if (!teamId || !type) {
      return createErrorResponse('Team ID and Usage Type are required', 400)
    }

    await permissionService.validateTeamAccess(request, teamId)

    const usageLimit = await usageService.createUsageLimit({
      teamId,
      type: type as UsageType,
      limit,
      softLimit,
      hardLimit,
    })

    return createSuccessResponse(usageLimit, 201)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return createErrorResponse(message, status)
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json()
    const { id, limit, softLimit, hardLimit } = body

    if (!id) {
      return createErrorResponse('Usage Limit ID is required', 400)
    }

    const userContext = permissionService.extractUserContext(request)

    const existingLimits = await usageService.getUsageLimits()
    const limitObj = existingLimits.find(l => l.id === id)
    
    if (limitObj) {
      permissionService.checkTeamAccess(userContext, limitObj.teamId)
    }

    const usageLimit = await usageService.updateUsageLimit({
      id,
      limit,
      softLimit,
      hardLimit,
    })

    return createSuccessResponse(usageLimit)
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
      return createErrorResponse('Usage Limit ID is required', 400)
    }

    const userContext = permissionService.extractUserContext(request)

    const existingLimits = await usageService.getUsageLimits()
    const limitObj = existingLimits.find(l => l.id === id)
    
    if (limitObj) {
      permissionService.checkTeamAccess(userContext, limitObj.teamId)
    }

    const result = await usageService.deleteUsageLimit(id)

    return createSuccessResponse(result)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return createErrorResponse(message, status)
  }
}
