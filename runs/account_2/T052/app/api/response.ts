import { NextResponse } from 'next/server';
import { isSaasError, toErrorResponse } from '@/lib/errors';

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    message: string;
    code: string;
    details?: Record<string, unknown>;
  };
  meta?: {
    timestamp: string;
    requestId?: string;
  };
}

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  Expires: '0',
};

export function createSuccessResponse<T>(
  data: T,
  meta?: { requestId?: string }
): NextResponse<ApiResponse<T>> {
  return NextResponse.json(
    {
      success: true,
      data,
      meta: {
        timestamp: new Date().toISOString(),
        ...meta,
      },
    },
    {
      headers: NO_CACHE_HEADERS,
    }
  );
}

export function createErrorResponse(
  error: unknown,
  meta?: { requestId?: string }
): NextResponse<ApiResponse<never>> {
  const errorResponse = toErrorResponse(error);

  console.error('API Error:', {
    error: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : undefined,
    ...meta,
  });

  return NextResponse.json(
    {
      success: false,
      error: {
        message: errorResponse.message,
        code: errorResponse.code,
        details: errorResponse.details,
      },
      meta: {
        timestamp: new Date().toISOString(),
        ...meta,
      },
    },
    {
      status: errorResponse.statusCode,
      headers: NO_CACHE_HEADERS,
    }
  );
}

export function handleApiError(
  error: unknown,
  meta?: { requestId?: string }
): NextResponse {
  if (isSaasError(error)) {
    return createErrorResponse(error, meta);
  }

  return createErrorResponse(
    new Error('An unexpected error occurred'),
    meta
  );
}
