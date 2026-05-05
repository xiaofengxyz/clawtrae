import { NextRequest, NextResponse } from 'next/server'
import { handleApiError } from '@/lib/errors'
import { invoiceService } from '@/lib/services/invoiceService'
import { permissionService } from '@/lib/services/permissionService'
import { createSuccessResponse, createErrorResponse } from '@/lib/apiResponse'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const teamId = searchParams.get('teamId')

    if (!teamId) {
      return createErrorResponse('Team ID is required', 400)
    }

    await permissionService.validateTeamAccess(request, teamId)

    const estimate = await invoiceService.getInvoiceEstimate(teamId)

    return createSuccessResponse(estimate)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return createErrorResponse(message, status)
  }
}
