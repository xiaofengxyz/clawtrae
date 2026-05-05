import { NextResponse } from 'next/server'
import { handleApiError, AppError } from '@/lib/errors'

export interface ApiSuccessResponse<T> {
  success: true
  data: T
  timestamp: string
}

export interface ApiErrorResponse {
  success: false
  error: {
    message: string
    code?: string
  }
  timestamp: string
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse

export function createSuccessResponse<T>(data: T, status: number = 200): NextResponse {
  const response: ApiSuccessResponse<T> = {
    success: true,
    data,
    timestamp: new Date().toISOString(),
  }
  return NextResponse.json(response, { status })
}

export function createErrorResponse(
  message: string,
  status: number = 500,
  code?: string
): NextResponse {
  const response: ApiErrorResponse = {
    success: false,
    error: {
      message,
      ...(code && { code }),
    },
    timestamp: new Date().toISOString(),
  }
  return NextResponse.json(response, { status })
}

export async function handleApiRequest<T>(
  handler: () => Promise<T>,
  successStatus: number = 200
): Promise<NextResponse> {
  try {
    const data = await handler()
    return createSuccessResponse(data, successStatus)
  } catch (error) {
    if (error instanceof AppError) {
      return createErrorResponse(error.message, error.statusCode)
    }
    const { message, status } = handleApiError(error)
    return createErrorResponse(message, status)
  }
}
