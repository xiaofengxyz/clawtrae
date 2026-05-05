export class SaasError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    code: string = 'INTERNAL_ERROR',
    statusCode: number = 500,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationError extends SaasError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 'VALIDATION_ERROR', 400, details);
  }
}

export class NotFoundError extends SaasError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 'NOT_FOUND', 404, details);
  }
}

export class ConflictError extends SaasError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 'CONFLICT', 409, details);
  }
}

export class UnauthorizedError extends SaasError {
  constructor(message: string = 'Unauthorized', details?: Record<string, unknown>) {
    super(message, 'UNAUTHORIZED', 401, details);
  }
}

export class ForbiddenError extends SaasError {
  constructor(message: string = 'Forbidden', details?: Record<string, unknown>) {
    super(message, 'FORBIDDEN', 403, details);
  }
}

export class UsageLimitExceededError extends SaasError {
  constructor(
    message: string,
    public readonly usageType: string,
    public readonly current: number,
    public readonly limit: number
  ) {
    super(message, 'USAGE_LIMIT_EXCEEDED', 429, { usageType, current, limit });
  }
}

export class SubscriptionError extends SaasError {
  constructor(
    message: string,
    public readonly subscriptionStatus?: string,
    details?: Record<string, unknown>
  ) {
    super(message, 'SUBSCRIPTION_ERROR', 402, { ...details, subscriptionStatus });
  }
}

export class BillingError extends SaasError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 'BILLING_ERROR', 402, details);
  }
}

export function isSaasError(error: unknown): error is SaasError {
  return error instanceof SaasError;
}

export function toErrorResponse(error: unknown): {
  message: string;
  code: string;
  statusCode: number;
  details?: Record<string, unknown>;
} {
  if (isSaasError(error)) {
    return {
      message: error.message,
      code: error.code,
      statusCode: error.statusCode,
      details: error.details,
    };
  }

  if (error instanceof Error) {
    return {
      message: error.message,
      code: 'INTERNAL_ERROR',
      statusCode: 500,
    };
  }

  return {
    message: 'An unexpected error occurred',
    code: 'INTERNAL_ERROR',
    statusCode: 500,
  };
}
