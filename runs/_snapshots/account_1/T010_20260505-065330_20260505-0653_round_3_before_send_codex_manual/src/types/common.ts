export type Id = string;

export interface Timestamp {
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

export interface ApiSuccess<T = unknown> {
  success: true;
  data: T;
}

export interface ApiError {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

export type ApiResponse<T = unknown> = ApiSuccess<T> | ApiError;

export interface PaginationParams {
  page?: number;
  pageSize?: number;
}

export interface SortParams {
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface FilterParams {
  [key: string]: string | number | boolean | string[] | undefined;
}

export interface QueryParams extends PaginationParams, SortParams, FilterParams {}

export type ProcessingStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface BatchOperationResult {
  success: boolean;
  processed: number;
  failed: number;
  errors: {
    id: Id;
    error: string;
  }[];
}
