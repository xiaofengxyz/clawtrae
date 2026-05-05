import {
  Id,
  TransactionFilterParams,
  DifferenceFilterParams,
  AttachmentFilterParams,
  QueryParams,
} from '../types';
import { isId } from './guards';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export const validateId = (value: unknown): ValidationResult => {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (value === undefined || value === null) {
    errors.push('ID is required');
    return { valid: false, errors, warnings };
  }

  if (typeof value !== 'string') {
    errors.push('ID must be a string');
    return { valid: false, errors, warnings };
  }

  if (value.trim().length === 0) {
    errors.push('ID cannot be empty');
    return { valid: false, errors, warnings };
  }

  if (!isId(value)) {
    errors.push('Invalid ID format');
  }

  return { valid: errors.length === 0, errors, warnings };
};

export const validateAmount = (value: unknown, options?: { min?: number; max?: number }): ValidationResult => {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (typeof value !== 'number') {
    errors.push('Amount must be a number');
    return { valid: false, errors, warnings };
  }

  if (isNaN(value)) {
    errors.push('Amount cannot be NaN');
    return { valid: false, errors, warnings };
  }

  if (!isFinite(value)) {
    errors.push('Amount must be finite');
    return { valid: false, errors, warnings };
  }

  if (options?.min !== undefined && value < options.min) {
    errors.push(`Amount must be at least ${options.min}`);
  }

  if (options?.max !== undefined && value > options.max) {
    errors.push(`Amount must be at most ${options.max}`);
  }

  if (Math.abs(value) > 1e15) {
    warnings.push('Amount is very large');
  }

  return { valid: errors.length === 0, errors, warnings };
};

export const validateDateString = (value: unknown): ValidationResult => {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (typeof value !== 'string') {
    errors.push('Date must be a string');
    return { valid: false, errors, warnings };
  }

  if (value.trim().length === 0) {
    errors.push('Date cannot be empty');
    return { valid: false, errors, warnings };
  }

  const date = new Date(value);
  if (isNaN(date.getTime())) {
    errors.push('Invalid date format');
    return { valid: false, errors, warnings };
  }

  const tooOld = new Date('1900-01-01');
  const tooFuture = new Date();
  tooFuture.setFullYear(tooFuture.getFullYear() + 100);

  if (date < tooOld) {
    warnings.push('Date is very far in the past');
  }
  if (date > tooFuture) {
    warnings.push('Date is very far in the future');
  }

  return { valid: errors.length === 0, errors, warnings };
};

export const validatePaginationParams = (params: Partial<QueryParams>): ValidationResult => {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (params.page !== undefined) {
    if (typeof params.page !== 'number') {
      errors.push('Page must be a number');
    } else if (params.page < 1) {
      errors.push('Page must be at least 1');
    }
  }

  if (params.pageSize !== undefined) {
    if (typeof params.pageSize !== 'number') {
      errors.push('PageSize must be a number');
    } else if (params.pageSize < 1) {
      errors.push('PageSize must be at least 1');
    } else if (params.pageSize > 1000) {
      warnings.push('PageSize is large, consider using pagination');
    }
  }

  return { valid: errors.length === 0, errors, warnings };
};

export const validateBatchOperation = (ids: Id[]): ValidationResult => {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!Array.isArray(ids)) {
    errors.push('IDs must be an array');
    return { valid: false, errors, warnings };
  }

  if (ids.length === 0) {
    errors.push('At least one ID is required');
    return { valid: false, errors, warnings };
  }

  if (ids.length > 500) {
    warnings.push('Large batch operation, consider splitting into smaller batches');
  }

  const uniqueIds = new Set<Id>();
  for (const id of ids) {
    const idValidation = validateId(id);
    if (!idValidation.valid) {
      errors.push(...idValidation.errors.map((e) => `ID "${id}": ${e}`));
    }
    if (uniqueIds.has(id)) {
      warnings.push(`Duplicate ID: ${id}`);
    }
    uniqueIds.add(id);
  }

  return { valid: errors.length === 0, errors, warnings };
};

export const validateSearchQuery = (query: string): ValidationResult => {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (typeof query !== 'string') {
    errors.push('Search query must be a string');
    return { valid: false, errors, warnings };
  }

  if (query.length > 200) {
    errors.push('Search query is too long (max 200 characters)');
  }

  if (query.length > 0 && query.length < 2) {
    warnings.push('Search query is very short, may return too many results');
  }

  return { valid: errors.length === 0, errors, warnings };
};

export const validateRequiredField = (value: unknown, fieldName: string): ValidationResult => {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (value === undefined || value === null) {
    errors.push(`${fieldName} is required`);
  } else if (typeof value === 'string' && value.trim().length === 0) {
    errors.push(`${fieldName} cannot be empty`);
  }

  return { valid: errors.length === 0, errors, warnings };
};

export const combineValidationResults = (...results: ValidationResult[]): ValidationResult => {
  const allErrors = results.flatMap((r) => r.errors);
  const allWarnings = results.flatMap((r) => r.warnings);
  return {
    valid: allErrors.length === 0,
    errors: allErrors,
    warnings: allWarnings,
  };
};
