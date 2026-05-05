import { ApiResponse, PaginatedResponse, ReconciliationDiff, DiffGroup, Attachment, ProcessingRule, Transaction } from '../types';

export class ApiError extends Error {
  constructor(
    message: string,
    public status?: number,
    public response?: ApiResponse<unknown>
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function requestJson(path: string) {
  const res = await fetch(path);
  if (!res.ok) throw new ApiError(`HTTP ${res.status}`, res.status);
  return res.json();
}

function checkApiResponse<T>(response: ApiResponse<T>): ApiResponse<T> {
  if (!response.success) {
    throw new ApiError(
      response.message || '操作失败',
      undefined,
      response
    );
  }
  return response;
}

export async function requestPost<T>(path: string, body: unknown): Promise<ApiResponse<T>> {
  const res = await fetch(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errorText = await res.text();
    throw new ApiError(`HTTP ${res.status}: ${errorText}`, res.status);
  }
  const json = await res.json();
  return checkApiResponse(json);
}

export async function requestPut<T>(path: string, body: unknown): Promise<ApiResponse<T>> {
  const res = await fetch(path, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errorText = await res.text();
    throw new ApiError(`HTTP ${res.status}: ${errorText}`, res.status);
  }
  const json = await res.json();
  return checkApiResponse(json);
}

export async function requestDelete<T>(path: string): Promise<ApiResponse<T>> {
  const res = await fetch(path, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const errorText = await res.text();
    throw new ApiError(`HTTP ${res.status}: ${errorText}`, res.status);
  }
  const json = await res.json();
  return checkApiResponse(json);
}

export const transactionApi = {
  getTransactions: async (params?: {
    page?: number;
    pageSize?: number;
    status?: Transaction['status'];
    startDate?: string;
    endDate?: string;
  }): Promise<PaginatedResponse<Transaction>> => {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append('page', params.page.toString());
    if (params?.pageSize) queryParams.append('pageSize', params.pageSize.toString());
    if (params?.status) queryParams.append('status', params.status);
    if (params?.startDate) queryParams.append('startDate', params.startDate);
    if (params?.endDate) queryParams.append('endDate', params.endDate);
    const queryString = queryParams.toString();
    return requestJson(`/api/transactions${queryString ? '?' + queryString : ''}`);
  },
  getTransaction: async (id: string): Promise<ApiResponse<Transaction>> => {
    return requestJson(`/api/transactions/${id}`);
  },
};

export const reconciliationDiffApi = {
  getDiffs: async (params?: {
    page?: number;
    pageSize?: number;
    status?: ReconciliationDiff['status'];
    diffType?: ReconciliationDiff['diffType'];
    groupId?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<PaginatedResponse<ReconciliationDiff>> => {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append('page', params.page.toString());
    if (params?.pageSize) queryParams.append('pageSize', params.pageSize.toString());
    if (params?.status) queryParams.append('status', params.status);
    if (params?.diffType) queryParams.append('diffType', params.diffType);
    if (params?.groupId) queryParams.append('groupId', params.groupId);
    if (params?.startDate) queryParams.append('startDate', params.startDate);
    if (params?.endDate) queryParams.append('endDate', params.endDate);
    const queryString = queryParams.toString();
    return requestJson(`/api/reconciliation-diffs${queryString ? '?' + queryString : ''}`);
  },
  getDiff: async (id: string): Promise<ApiResponse<ReconciliationDiff>> => {
    return requestJson(`/api/reconciliation-diffs/${id}`);
  },
  updateDiff: async (
    id: string,
    updates: Partial<Pick<ReconciliationDiff, 'status' | 'notes' | 'groupId'>>
  ): Promise<ApiResponse<ReconciliationDiff>> => {
    return requestPut(`/api/reconciliation-diffs/${id}`, updates);
  },
  batchUpdateDiffs: async (
    ids: string[],
    updates: Partial<Pick<ReconciliationDiff, 'status' | 'groupId'>>
  ): Promise<ApiResponse<{ updated: number }>> => {
    return requestPost('/api/reconciliation-diffs/batch-update', { ids, updates });
  },
};

export const diffGroupApi = {
  getGroups: async (params?: {
    page?: number;
    pageSize?: number;
    status?: DiffGroup['status'];
    diffType?: ReconciliationDiff['diffType'];
  }): Promise<PaginatedResponse<DiffGroup>> => {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append('page', params.page.toString());
    if (params?.pageSize) queryParams.append('pageSize', params.pageSize.toString());
    if (params?.status) queryParams.append('status', params.status);
    if (params?.diffType) queryParams.append('diffType', params.diffType);
    const queryString = queryParams.toString();
    return requestJson(`/api/diff-groups${queryString ? '?' + queryString : ''}`);
  },
  getGroup: async (id: string): Promise<ApiResponse<DiffGroup>> => {
    return requestJson(`/api/diff-groups/${id}`);
  },
  createGroup: async (data: {
    name: string;
    diffType: ReconciliationDiff['diffType'];
    diffIds: string[];
  }): Promise<ApiResponse<DiffGroup>> => {
    return requestPost('/api/diff-groups', data);
  },
  updateGroup: async (
    id: string,
    updates: Partial<Pick<DiffGroup, 'name' | 'status' | 'diffIds'>>
  ): Promise<ApiResponse<DiffGroup>> => {
    return requestPut(`/api/diff-groups/${id}`, updates);
  },
  deleteGroup: async (id: string): Promise<ApiResponse<null>> => {
    return requestDelete(`/api/diff-groups/${id}`);
  },
};

export const attachmentApi = {
  getAttachments: async (params?: {
    diffId?: string;
    transactionId?: string;
  }): Promise<ApiResponse<Attachment[]>> => {
    const queryParams = new URLSearchParams();
    if (params?.diffId) queryParams.append('diffId', params.diffId);
    if (params?.transactionId) queryParams.append('transactionId', params.transactionId);
    const queryString = queryParams.toString();
    return requestJson(`/api/attachments${queryString ? '?' + queryString : ''}`);
  },
  getAttachment: async (id: string): Promise<ApiResponse<Attachment>> => {
    return requestJson(`/api/attachments/${id}`);
  },
  uploadAttachment: async (data: {
    file: File;
    diffId?: string;
    transactionId?: string;
  }): Promise<ApiResponse<Attachment>> => {
    const formData = new FormData();
    formData.append('file', data.file);
    if (data.diffId) formData.append('diffId', data.diffId);
    if (data.transactionId) formData.append('transactionId', data.transactionId);
    const res = await fetch('/api/attachments', {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      const errorText = await res.text();
      throw new ApiError(`HTTP ${res.status}: ${errorText}`, res.status);
    }
    const json = await res.json();
    return checkApiResponse(json);
  },
  deleteAttachment: async (id: string): Promise<ApiResponse<null>> => {
    return requestDelete(`/api/attachments/${id}`);
  },
};

export const processingRuleApi = {
  getRules: async (params?: {
    isActive?: boolean;
  }): Promise<ApiResponse<ProcessingRule[]>> => {
    const queryParams = new URLSearchParams();
    if (params?.isActive !== undefined) queryParams.append('isActive', params.isActive.toString());
    const queryString = queryParams.toString();
    return requestJson(`/api/processing-rules${queryString ? '?' + queryString : ''}`);
  },
  getRule: async (id: string): Promise<ApiResponse<ProcessingRule>> => {
    return requestJson(`/api/processing-rules/${id}`);
  },
  createRule: async (data: Omit<ProcessingRule, 'id' | 'createdAt'>): Promise<ApiResponse<ProcessingRule>> => {
    return requestPost('/api/processing-rules', data);
  },
  updateRule: async (
    id: string,
    updates: Partial<Omit<ProcessingRule, 'id' | 'createdAt'>>
  ): Promise<ApiResponse<ProcessingRule>> => {
    return requestPut(`/api/processing-rules/${id}`, updates);
  },
  deleteRule: async (id: string): Promise<ApiResponse<null>> => {
    return requestDelete(`/api/processing-rules/${id}`);
  },
  executeRule: async (id: string): Promise<ApiResponse<{ processed: number; errors: string[] }>> => {
    return requestPost(`/api/processing-rules/${id}/execute`, {});
  },
  executeRules: async (ruleIds: string[]): Promise<ApiResponse<{ processed: number; errors: string[] }>> => {
    return requestPost('/api/processing-rules/execute', { ruleIds });
  },
};
