export type Transaction = {
  id: string;
  date: string;
  amount: number;
  description: string;
  category: string;
  status: 'pending' | 'matched' | 'unmatched';
  attachments?: string[];
};

export type DifferenceType = 'amount' | 'date' | 'status' | 'other';
export type ProcessingStatus = 'pending' | 'processed' | 'ignored' | 'reviewed';

export type Difference = {
  id: string;
  transactionId: string;
  type: DifferenceType;
  amount: number;
  expectedAmount: number;
  actualAmount: number;
  description: string;
  status: ProcessingStatus;
  createdAt: string;
  updatedAt: string;
  attachments?: string[];
  notes?: string;
};

export type Attachment = {
  id: string;
  name: string;
  type: string;
  size: number;
  url: string;
  uploadedAt: string;
};

export type BatchProcessRule = {
  id?: string;
  name: string;
  minAmount?: number;
  maxAmount?: number;
  differenceType?: DifferenceType;
  status?: ProcessingStatus;
  action: 'mark_processed' | 'mark_ignored';
};

export type PaginatedResponse<T> = {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
};

export type ApiError = {
  message: string;
  code?: string;
  details?: Record<string, unknown>;
};

async function requestJson<T>(path: string, options?: RequestInit): Promise<T> {
  try {
    const res = await fetch(path, {
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
      ...options,
    });
    
    if (!res.ok) {
      let errorData: ApiError = { message: `HTTP ${res.status}` };
      try {
        errorData = await res.json();
      } catch {
        // If parsing fails, use default error
      }
      throw new Error(errorData.message, { cause: errorData });
    }
    
    return res.json() as Promise<T>;
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }
    throw new Error('网络请求失败', { cause: error });
  }
}

export const transactionApi = {
  getTransactions: async (params?: {
    page?: number;
    pageSize?: number;
    status?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<PaginatedResponse<Transaction>> => {
    const searchParams = new URLSearchParams();
    if (params?.page) searchParams.set('page', params.page.toString());
    if (params?.pageSize) searchParams.set('pageSize', params.pageSize.toString());
    if (params?.status) searchParams.set('status', params.status);
    if (params?.startDate) searchParams.set('startDate', params.startDate);
    if (params?.endDate) searchParams.set('endDate', params.endDate);
    
    const queryString = searchParams.toString();
    return requestJson<PaginatedResponse<Transaction>>(
      `/api/transactions${queryString ? `?${queryString}` : ''}`
    );
  },
  
  getTransaction: async (id: string): Promise<Transaction> => {
    return requestJson<Transaction>(`/api/transactions/${id}`);
  },
};

export const differenceApi = {
  getDifferences: async (params?: {
    page?: number;
    pageSize?: number;
    status?: ProcessingStatus;
    type?: DifferenceType;
    groupBy?: 'status' | 'type';
  }): Promise<PaginatedResponse<Difference>> => {
    const searchParams = new URLSearchParams();
    if (params?.page) searchParams.set('page', params.page.toString());
    if (params?.pageSize) searchParams.set('pageSize', params.pageSize.toString());
    if (params?.status) searchParams.set('status', params.status);
    if (params?.type) searchParams.set('type', params.type);
    if (params?.groupBy) searchParams.set('groupBy', params.groupBy);
    
    const queryString = searchParams.toString();
    return requestJson<PaginatedResponse<Difference>>(
      `/api/differences${queryString ? `?${queryString}` : ''}`
    );
  },
  
  getDifference: async (id: string): Promise<Difference> => {
    return requestJson<Difference>(`/api/differences/${id}`);
  },
  
  updateStatus: async (id: string, status: ProcessingStatus, notes?: string): Promise<Difference> => {
    return requestJson<Difference>(`/api/differences/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status, notes }),
    });
  },
  
  batchUpdateStatus: async (rule: BatchProcessRule): Promise<{
    updated: number;
    ids: string[];
  }> => {
    return requestJson<{ updated: number; ids: string[] }>('/api/differences/batch', {
      method: 'POST',
      body: JSON.stringify(rule),
    });
  },
  
  getGroupedByStatus: async (): Promise<Record<ProcessingStatus, Difference[]>> => {
    return requestJson<Record<ProcessingStatus, Difference[]>>('/api/differences/grouped/status');
  },
};

export const attachmentApi = {
  getAttachments: async (entityType: 'transaction' | 'difference', entityId: string): Promise<Attachment[]> => {
    return requestJson<Attachment[]>(`/api/${entityType}s/${entityId}/attachments`);
  },
  
  getAttachmentPreview: async (id: string): Promise<{ url: string; type: string }> => {
    return requestJson<{ url: string; type: string }>(`/api/attachments/${id}/preview`);
  },
  
  uploadAttachment: async (
    entityType: 'transaction' | 'difference',
    entityId: string,
    file: File
  ): Promise<Attachment> => {
    const formData = new FormData();
    formData.append('file', file);
    
    const res = await fetch(`/api/${entityType}s/${entityId}/attachments`, {
      method: 'POST',
      body: formData,
    });
    
    if (!res.ok) {
      let errorData: ApiError = { message: `HTTP ${res.status}` };
      try {
        errorData = await res.json();
      } catch {
        // If parsing fails, use default error
      }
      throw new Error(errorData.message, { cause: errorData });
    }
    
    return res.json() as Promise<Attachment>;
  },
  
  deleteAttachment: async (id: string): Promise<void> => {
    return requestJson<void>(`/api/attachments/${id}`, {
      method: 'DELETE',
    });
  },
};
