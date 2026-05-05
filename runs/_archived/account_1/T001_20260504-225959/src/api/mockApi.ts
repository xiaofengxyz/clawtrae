import {
  mockTransactions,
  mockDifferences,
  mockAttachments,
  createPaginatedResponse,
  filterDifferences,
  groupDifferencesByStatus,
} from './mockData';
import type {
  Transaction,
  Difference,
  Attachment,
  PaginatedResponse,
  ProcessingStatus,
  DifferenceType,
  BatchProcessRule,
} from './client';

export const mockTransactionApi = {
  getTransactions: async (params?: {
    page?: number;
    pageSize?: number;
    status?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<PaginatedResponse<Transaction>> => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    
    let filtered = [...mockTransactions];
    
    if (params?.status) {
      filtered = filtered.filter((t) => t.status === params.status);
    }
    
    if (params?.startDate) {
      filtered = filtered.filter((t) => t.date >= params.startDate!);
    }
    
    if (params?.endDate) {
      filtered = filtered.filter((t) => t.date <= params.endDate!);
    }
    
    return createPaginatedResponse(
      filtered,
      params?.page || 1,
      params?.pageSize || 20
    );
  },

  getTransaction: async (id: string): Promise<Transaction> => {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const transaction = mockTransactions.find((t) => t.id === id);
    if (!transaction) {
      throw new Error(`Transaction not found: ${id}`);
    }
    return transaction;
  },
};

let currentMockDifferences = [...mockDifferences];

export const mockDifferenceApi = {
  getDifferences: async (params?: {
    page?: number;
    pageSize?: number;
    status?: ProcessingStatus;
    type?: DifferenceType;
    minAmount?: number;
    maxAmount?: number;
  }): Promise<PaginatedResponse<Difference>> => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    
    const filtered = filterDifferences(currentMockDifferences, params);
    
    return createPaginatedResponse(
      filtered,
      params?.page || 1,
      params?.pageSize || 20
    );
  },

  getDifference: async (id: string): Promise<Difference> => {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const difference = currentMockDifferences.find((d) => d.id === id);
    if (!difference) {
      throw new Error(`Difference not found: ${id}`);
    }
    return difference;
  },

  updateStatus: async (
    id: string,
    status: ProcessingStatus,
    notes?: string
  ): Promise<Difference> => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    
    const index = currentMockDifferences.findIndex((d) => d.id === id);
    if (index === -1) {
      throw new Error(`Difference not found: ${id}`);
    }
    
    const updatedDifference: Difference = {
      ...currentMockDifferences[index],
      status,
      updatedAt: new Date().toISOString(),
      ...(notes !== undefined ? { notes } : {}),
    };
    
    currentMockDifferences[index] = updatedDifference;
    return updatedDifference;
  },

  batchUpdateStatus: async (rule: BatchProcessRule): Promise<{
    updated: number;
    ids: string[];
  }> => {
    await new Promise((resolve) => setTimeout(resolve, 800));
    
    const newStatus: ProcessingStatus =
      rule.action === 'mark_processed' ? 'processed' : 'ignored';
    
    const filtered = filterDifferences(currentMockDifferences, {
      status: rule.status,
      type: rule.differenceType,
      minAmount: rule.minAmount,
      maxAmount: rule.maxAmount,
    });
    
    const updatedIds = filtered.map((d) => d.id);
    
    currentMockDifferences = currentMockDifferences.map((d) => {
      if (updatedIds.includes(d.id)) {
        return {
          ...d,
          status: newStatus,
          updatedAt: new Date().toISOString(),
          notes: d.notes
            ? `${d.notes}\n批量处理: ${rule.name}`
            : `批量处理: ${rule.name}`,
        };
      }
      return d;
    });
    
    return {
      updated: updatedIds.length,
      ids: updatedIds,
    };
  },

  getGroupedByStatus: async (): Promise<Record<ProcessingStatus, Difference[]>> => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    return groupDifferencesByStatus(currentMockDifferences);
  },
};

export const mockAttachmentApi = {
  getAttachments: async (
    entityType: 'transaction' | 'difference',
    entityId: string
  ): Promise<Attachment[]> => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    
    let entity: Transaction | Difference | undefined;
    
    if (entityType === 'transaction') {
      entity = mockTransactions.find((t) => t.id === entityId);
    } else {
      entity = currentMockDifferences.find((d) => d.id === entityId);
    }
    
    if (!entity?.attachments) {
      return [];
    }
    
    return mockAttachments.filter((a) => entity.attachments!.includes(a.id));
  },

  getAttachmentPreview: async (
    id: string
  ): Promise<{ url: string; type: string }> => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    
    const attachment = mockAttachments.find((a) => a.id === id);
    if (!attachment) {
      throw new Error(`Attachment not found: ${id}`);
    }
    
    if (attachment.type === 'image/jpeg') {
      return {
        url: 'https://picsum.photos/800/600',
        type: attachment.type,
      };
    }
    
    return {
      url: attachment.url,
      type: attachment.type,
    };
  },

  uploadAttachment: async (
    entityType: 'transaction' | 'difference',
    entityId: string,
    file: File
  ): Promise<Attachment> => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    
    const newAttachment: Attachment = {
      id: `att-${Date.now()}`,
      name: file.name,
      type: file.type,
      size: file.size,
      url: `https://example.com/attachments/${`att-${Date.now()}`}`,
      uploadedAt: new Date().toISOString(),
    };
    
    mockAttachments.push(newAttachment);
    return newAttachment;
  },

  deleteAttachment: async (id: string): Promise<void> => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    
    const index = mockAttachments.findIndex((a) => a.id === id);
    if (index !== -1) {
      mockAttachments.splice(index, 1);
    }
  },
};

export function resetMockData(): void {
  currentMockDifferences = [...mockDifferences];
}
