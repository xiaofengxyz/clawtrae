import { NextRequest, NextResponse } from 'next/server'
import { handleApiError } from '@/lib/errors'
import { PlanType } from '@prisma/client'
import { subscriptionService } from '@/lib/services/subscriptionService'
import { permissionService } from '@/lib/services/permissionService'
import { createSuccessResponse, createErrorResponse } from '@/lib/apiResponse'

export async function GET() {
  try {
    const plans = await subscriptionService.getPlans()
    return createSuccessResponse(plans)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return createErrorResponse(message, status)
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { name, type, description, price, currency, features, limits } = body

    if (!name || !type) {
      return createErrorResponse('Plan name and type are required', 400)
    }

    await permissionService.validateAdminAccess(request)

    const plan = await subscriptionService.createPlan({
      name,
      type: type as PlanType,
      description,
      price,
      currency,
      features,
      limits,
    })

    return createSuccessResponse(plan, 201)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return createErrorResponse(message, status)
  }
}
