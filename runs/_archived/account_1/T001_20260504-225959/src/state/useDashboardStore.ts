import { create } from 'zustand';
import type { 
  Difference, 
  ProcessingStatus, 
  BatchProcessRule, 
  Attachment,
  PaginatedResponse 
} from '../api/client';

export type NotificationType = 'success' | 'error' | 'info' | 'warning';

export type Notification = {
  id: string;
  type: NotificationType;
  message: string;
  duration?: number;
};

export type AttachmentPreviewState = {
  isOpen: boolean;
  attachment: Attachment | null;
  previewUrl: string | null;
  loading: boolean;
  error: string | null;
};

export type BatchProcessState = {
  isOpen: boolean;
  rule: BatchProcessRule;
  previewCount: number;
  loading: boolean;
  error: string | null;
};

export type FilterState = {
  status?: ProcessingStatus;
  type?: string;
  minAmount?: number;
  maxAmount?: number;
  startDate?: string;
  endDate?: string;
};

export type DifferenceGroup = {
  status: ProcessingStatus;
  label: string;
  count: number;
  items: Difference[];
};

type DashboardState = {
  selected: string | null;
  setSelected: (id: string | null) => void;
  
  differences: PaginatedResponse<Difference> | null;
  groupedDifferences: Record<ProcessingStatus, Difference[]>;
  loadingDifferences: boolean;
  differencesError: string | null;
  
  filters: FilterState;
  setFilters: (filters: Partial<FilterState>) => void;
  resetFilters: () => void;
  
  currentPage: number;
  pageSize: number;
  setCurrentPage: (page: number) => void;
  setPageSize: (size: number) => void;
  
  attachmentPreview: AttachmentPreviewState;
  openAttachmentPreview: (attachment: Attachment) => void;
  closeAttachmentPreview: () => void;
  setAttachmentPreviewUrl: (url: string) => void;
  setAttachmentPreviewLoading: (loading: boolean) => void;
  setAttachmentPreviewError: (error: string | null) => void;
  
  batchProcess: BatchProcessState;
  openBatchProcess: () => void;
  closeBatchProcess: () => void;
  setBatchRule: (rule: Partial<BatchProcessRule>) => void;
  setBatchPreviewCount: (count: number) => void;
  setBatchLoading: (loading: boolean) => void;
  setBatchError: (error: string | null) => void;
  
  notifications: Notification[];
  addNotification: (notification: Omit<Notification, 'id'>) => void;
  removeNotification: (id: string) => void;
  clearNotifications: () => void;
};

const statusLabels: Record<ProcessingStatus, string> = {
  pending: '待处理',
  processed: '已处理',
  ignored: '已忽略',
  reviewed: '已复核',
};

export const useDashboardStore = create<DashboardState>((set, get) => ({
  selected: null,
  setSelected: (id) => set({ selected: id }),
  
  differences: null,
  groupedDifferences: {
    pending: [],
    processed: [],
    ignored: [],
    reviewed: [],
  },
  loadingDifferences: false,
  differencesError: null,
  
  filters: {},
  setFilters: (newFilters) => {
    const currentFilters = get().filters;
    set({ 
      filters: { ...currentFilters, ...newFilters },
      currentPage: 1 
    });
  },
  resetFilters: () => set({ filters: {}, currentPage: 1 }),
  
  currentPage: 1,
  pageSize: 20,
  setCurrentPage: (page) => set({ currentPage: page }),
  setPageSize: (size) => set({ pageSize: size, currentPage: 1 }),
  
  attachmentPreview: {
    isOpen: false,
    attachment: null,
    previewUrl: null,
    loading: false,
    error: null,
  },
  openAttachmentPreview: (attachment) => set({
    attachmentPreview: {
      isOpen: true,
      attachment,
      previewUrl: null,
      loading: true,
      error: null,
    },
  }),
  closeAttachmentPreview: () => set({
    attachmentPreview: {
      isOpen: false,
      attachment: null,
      previewUrl: null,
      loading: false,
      error: null,
    },
  }),
  setAttachmentPreviewUrl: (url) => set((state) => ({
    attachmentPreview: {
      ...state.attachmentPreview,
      previewUrl: url,
      loading: false,
    },
  })),
  setAttachmentPreviewLoading: (loading) => set((state) => ({
    attachmentPreview: { ...state.attachmentPreview, loading },
  })),
  setAttachmentPreviewError: (error) => set((state) => ({
    attachmentPreview: { ...state.attachmentPreview, error, loading: false },
  })),
  
  batchProcess: {
    isOpen: false,
    rule: {
      name: '',
      action: 'mark_processed',
    },
    previewCount: 0,
    loading: false,
    error: null,
  },
  openBatchProcess: () => set((state) => ({
    batchProcess: {
      ...state.batchProcess,
      isOpen: true,
      error: null,
      previewCount: 0,
    },
  })),
  closeBatchProcess: () => set((state) => ({
    batchProcess: {
      ...state.batchProcess,
      isOpen: false,
      error: null,
      previewCount: 0,
    },
  })),
  setBatchRule: (rule) => set((state) => ({
    batchProcess: {
      ...state.batchProcess,
      rule: { ...state.batchProcess.rule, ...rule },
    },
  })),
  setBatchPreviewCount: (count) => set((state) => ({
    batchProcess: { ...state.batchProcess, previewCount: count },
  })),
  setBatchLoading: (loading) => set((state) => ({
    batchProcess: { ...state.batchProcess, loading },
  })),
  setBatchError: (error) => set((state) => ({
    batchProcess: { ...state.batchProcess, error },
  })),
  
  notifications: [],
  addNotification: (notification) => {
    const id = Date.now().toString();
    const newNotification = { ...notification, id };
    set((state) => ({
      notifications: [...state.notifications, newNotification],
    }));
    
    if (notification.duration !== 0) {
      const duration = notification.duration || 3000;
      setTimeout(() => {
        get().removeNotification(id);
      }, duration);
    }
  },
  removeNotification: (id) => set((state) => ({
    notifications: state.notifications.filter((n) => n.id !== id),
  })),
  clearNotifications: () => set({ notifications: [] }),
}));

export { statusLabels };
