import {
  ApiError,
  NetworkError,
  ValidationError,
  NotFoundError,
  UnauthorizedError,
  ForbiddenError,
  ConflictError,
  ApiResponse,
} from '../types';

export interface RequestConfig extends RequestInit {
  headers?: Record<string, string>;
  params?: Record<string, string | number | boolean | undefined>;
  timeout?: number;
}

export interface ApiClientConfig {
  baseUrl: string;
  timeout: number;
  defaultHeaders: Record<string, string>;
}

const DEFAULT_CONFIG: ApiClientConfig = {
  baseUrl: '/api',
  timeout: 30000,
  defaultHeaders: {
    'Content-Type': 'application/json',
  },
};

export class ApiClient {
  private config: ApiClientConfig;

  constructor(config: Partial<ApiClientConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  private buildUrl(endpoint: string, params?: Record<string, string | number | boolean | undefined>): string {
    const url = new URL(endpoint, this.config.baseUrl);
    
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          url.searchParams.append(key, String(value));
        }
      });
    }
    
    return url.toString();
  }

  private handleResponse = async <T>(response: Response): Promise<T> => {
    if (!response.ok) {
      let errorData: { code?: string; message?: string; details?: Record<string, unknown> } = {};
      
      try {
        const contentType = response.headers.get('content-type');
        if (contentType?.includes('application/json')) {
          errorData = await response.json();
        }
      } catch {
        // Ignore parse errors
      }

      const message = errorData.message || `HTTP Error ${response.status}`;
      const code = errorData.code || this.getErrorCodeFromStatus(response.status);

      switch (response.status) {
        case 400:
          throw new ValidationError(message, errorData.details);
        case 401:
          throw new UnauthorizedError(message);
        case 403:
          throw new ForbiddenError(message);
        case 404:
          throw new NotFoundError(message);
        case 409:
          throw new ConflictError(message);
        default:
          throw new ApiError(message, code, response.status, errorData.details);
      }
    }

    const contentType = response.headers.get('content-type');
    if (contentType?.includes('application/json')) {
      const json = await response.json() as ApiResponse<T>;
      if ('success' in json && !json.success) {
        throw new ApiError(
          json.error?.message || 'Request failed',
          json.error?.code || 'UNKNOWN_ERROR',
          response.status,
          json.error?.details
        );
      }
      return ('data' in json ? json.data : json) as T;
    }

    return (await response.text()) as unknown as T;
  };

  private getErrorCodeFromStatus(status: number): string {
    switch (status) {
      case 400: return 'BAD_REQUEST';
      case 401: return 'UNAUTHORIZED';
      case 403: return 'FORBIDDEN';
      case 404: return 'NOT_FOUND';
      case 409: return 'CONFLICT';
      case 500: return 'INTERNAL_SERVER_ERROR';
      default: return `HTTP_${status}`;
    }
  }

  private async request<T>(
    endpoint: string,
    config: RequestConfig = {}
  ): Promise<T> {
    const { params, timeout = this.config.timeout, ...fetchConfig } = config;

    const url = this.buildUrl(endpoint, params);

    const headers: Record<string, string> = {
      ...this.config.defaultHeaders,
      ...(fetchConfig.headers || {}),
    };

    if (headers['Content-Type'] === 'application/json' && fetchConfig.body) {
      try {
        JSON.parse(fetchConfig.body as string);
      } catch {
        if (typeof fetchConfig.body === 'object' && !(fetchConfig.body instanceof FormData)) {
          fetchConfig.body = JSON.stringify(fetchConfig.body);
        }
      }
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(url, {
        ...fetchConfig,
        headers,
        signal: controller.signal,
      });

      return await this.handleResponse<T>(response);
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new NetworkError(`Request timeout after ${timeout}ms`);
      }
      if (error instanceof ApiError) {
        throw error;
      }
      throw new NetworkError(error instanceof Error ? error.message : 'Network error');
    } finally {
      clearTimeout(timeoutId);
    }
  }

  get<T>(endpoint: string, config?: RequestConfig): Promise<T> {
    return this.request<T>(endpoint, { ...config, method: 'GET' });
  }

  post<T>(endpoint: string, body?: unknown, config?: RequestConfig): Promise<T> {
    return this.request<T>(endpoint, {
      ...config,
      method: 'POST',
      body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined,
    });
  }

  put<T>(endpoint: string, body?: unknown, config?: RequestConfig): Promise<T> {
    return this.request<T>(endpoint, {
      ...config,
      method: 'PUT',
      body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined,
    });
  }

  patch<T>(endpoint: string, body?: unknown, config?: RequestConfig): Promise<T> {
    return this.request<T>(endpoint, {
      ...config,
      method: 'PATCH',
      body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined,
    });
  }

  delete<T>(endpoint: string, config?: RequestConfig): Promise<T> {
    return this.request<T>(endpoint, { ...config, method: 'DELETE' });
  }
}

export const apiClient = new ApiClient();
