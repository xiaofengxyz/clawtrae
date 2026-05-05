import { Prisma } from "@prisma/client";

export type OperationResult<T> = {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
};

export const ErrorCodes = {
  VALIDATION_ERROR: "VALIDATION_ERROR",
  DATABASE_ERROR: "DATABASE_ERROR",
  CONCURRENT_MODIFICATION: "CONCURRENT_MODIFICATION",
  NOT_FOUND: "NOT_FOUND",
  UNKNOWN_ERROR: "UNKNOWN_ERROR",
} as const;

export function createSuccessResult<T>(data: T): OperationResult<T> {
  return { success: true, data };
}

export function createErrorResult<T>(
  code: string,
  message: string,
  details?: unknown
): OperationResult<T> {
  return {
    success: false,
    error: { code, message, details },
  };
}

export function handlePrismaError(error: unknown): { code: string; message: string; details: unknown } {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case "P2002":
        return {
          code: ErrorCodes.VALIDATION_ERROR,
          message: "Unique constraint violation",
          details: error.meta,
        };
      case "P2025":
        return {
          code: ErrorCodes.NOT_FOUND,
          message: "Record not found",
          details: error.meta,
        };
      default:
        return {
          code: ErrorCodes.DATABASE_ERROR,
          message: error.message,
          details: { code: error.code, meta: error.meta },
        };
    }
  }

  if (error instanceof Prisma.PrismaClientValidationError) {
    return {
      code: ErrorCodes.VALIDATION_ERROR,
      message: "Validation error",
      details: error.message,
    };
  }

  if (error instanceof Error) {
    return {
      code: ErrorCodes.UNKNOWN_ERROR,
      message: error.message,
      details: error.stack,
    };
  }

  return {
    code: ErrorCodes.UNKNOWN_ERROR,
    message: "An unknown error occurred",
    details: error,
  };
}

export async function executeWithErrorHandling<T>(
  operation: () => Promise<T>
): Promise<OperationResult<T>> {
  try {
    const result = await operation();
    return createSuccessResult(result);
  } catch (error) {
    const { code, message, details } = handlePrismaError(error);
    return createErrorResult(code, message, details);
  }
}

export type IdempotencyCheckFn<T> = (existing: T | null) => boolean;

export async function executeIdempotentOperation<T, U>(
  findExisting: () => Promise<T | null>,
  shouldSkip: IdempotencyCheckFn<T>,
  executeOperation: () => Promise<U>
): Promise<U | T> {
  const existing = await findExisting();

  if (shouldSkip(existing)) {
    return existing as T;
  }

  return executeOperation();
}

export type OptimisticLockConfig = {
  maxRetries: number;
  retryDelayMs: number;
};

export const DEFAULT_OPTIMISTIC_LOCK_CONFIG: OptimisticLockConfig = {
  maxRetries: 3,
  retryDelayMs: 100,
};

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function executeWithOptimisticLock<T>(
  operation: () => Promise<T>,
  isConcurrentError: (error: unknown) => boolean,
  config: OptimisticLockConfig = DEFAULT_OPTIMISTIC_LOCK_CONFIG
): Promise<T> {
  const { maxRetries, retryDelayMs } = config;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (isConcurrentError(error) && attempt < maxRetries) {
        await delay(retryDelayMs * (attempt + 1));
        continue;
      }
      throw error;
    }
  }

  throw lastError;
}

export type UserLessonKey = {
  userId: string;
  lessonId: string;
};

export type UserQuizKey = {
  userId: string;
  quizId: string;
};

export function isProgressCompleted(progress: { completedAt: Date | null } | null): boolean {
  return progress !== null && progress.completedAt !== null;
}
