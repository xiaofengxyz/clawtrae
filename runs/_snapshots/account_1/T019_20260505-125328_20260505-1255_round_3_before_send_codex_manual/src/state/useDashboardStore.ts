import { create } from 'zustand';
import {
  DifferenceItem,
  DifferenceGroup,
  GroupType,
  Attachment,
  ProcessingRule,
  ProcessingStatus,
  ToastMessage,
  BatchOperationResult,
} from '../types';
import { mockApi } from '../api/client';

interface DashboardState {
  selected: string | null;
  setSelected: (id: string | null) => void;

  differences: DifferenceItem[];
  groupedDifferences: DifferenceGroup[];
  currentGroupType: GroupType;
  isLoadingDifferences: boolean;
  differenceError: string | null;

  fetchDifferences: () => Promise<void>;
  setDifferences: (differences: DifferenceItem[]) => void;
  groupDifferences: (groupType: GroupType) => void;
  setCurrentGroupType: (groupType: GroupType) => void;
  updateDifferenceStatus: (id: string, status: ProcessingStatus) => void;

  selectedAttachment: Attachment | null;
  isPreviewOpen: boolean;
  isLoadingAttachment: boolean;
  attachmentError: string | null;

  openAttachmentPreview: (attachment: Attachment) => void;
  closeAttachmentPreview: () => void;
  setIsLoadingAttachment: (loading: boolean) => void;
  setAttachmentError: (error: string | null) => void;

  selectedItems: string[];
  processingRules: ProcessingRule[];
  isLoadingRules: boolean;
  rulesError: string | null;
  isProcessingBatch: boolean;
  batchResult: BatchOperationResult | null;

  toggleItemSelection: (id: string) => void;
  selectAllItems: (ids: string[]) => void;
  clearSelection: () => void;
  fetchProcessingRules: () => Promise<void>;
  setProcessingRules: (rules: ProcessingRule[]) => void;
  setIsProcessingBatch: (processing: boolean) => void;
  setBatchResult: (result: BatchOperationResult | null) => void;
  applyBatchUpdate: (ids: string[], status: ProcessingStatus) => void;

  toasts: ToastMessage[];
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  removeToast: (id: string) => void;
}

const getDifferenceTypeName = (type: string): string => {
  const names: Record<string, string> = {
    amount_mismatch: '金额不匹配',
    missing_record: '缺失记录',
    duplicate_record: '重复记录',
    date_mismatch: '日期不匹配',
    unknown: '未知差异',
  };
  return names[type] || type;
};

const getAccountTypeName = (type: string): string => {
  const names: Record<string, string> = {
    bank: '银行账户',
    ledger: '分类账',
  };
  return names[type] || type;
};

const getStatusName = (status: string): string => {
  const names: Record<string, string> = {
    pending: '待处理',
    processing: '处理中',
    resolved: '已解决',
    ignored: '已忽略',
  };
  return names[status] || status;
};

const groupByField = (
  items: DifferenceItem[],
  field: keyof DifferenceItem,
  getName: (key: string) => string
): DifferenceGroup[] => {
  const groups: Record<string, DifferenceItem[]> = {};

  items.forEach((item) => {
    const key = String(item[field]);
    if (!groups[key]) {
      groups[key] = [];
    }
    groups[key].push(item);
  });

  return Object.entries(groups).map(([key, groupItems]) => ({
    groupKey: key,
    groupName: getName(key),
    groupType: field as GroupType,
    items: groupItems,
    count: groupItems.length,
    totalAmount: groupItems.reduce((sum, item) => sum + item.amount, 0),
  }));
};

const groupByDate = (items: DifferenceItem[]): DifferenceGroup[] => {
  const groups: Record<string, DifferenceItem[]> = {};

  items.forEach((item) => {
    const date = item.transactionDate;
    if (!groups[date]) {
      groups[date] = [];
    }
    groups[date].push(item);
  });

  return Object.entries(groups)
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([key, groupItems]) => ({
      groupKey: key,
      groupName: key,
      groupType: 'date' as GroupType,
      items: groupItems,
      count: groupItems.length,
      totalAmount: groupItems.reduce((sum, item) => sum + item.amount, 0),
    }));
};

export const useDashboardStore = create<DashboardState>((set, get) => ({
  selected: null,
  setSelected: (id) => set({ selected: id }),

  differences: [],
  groupedDifferences: [],
  currentGroupType: 'differenceType',
  isLoadingDifferences: false,
  differenceError: null,

  fetchDifferences: async () => {
    set({ isLoadingDifferences: true, differenceError: null });
    try {
      const mockDifferences = mockApi.generateMockDifferences();
      set({ differences: mockDifferences, isLoadingDifferences: false });
      get().groupDifferences(get().currentGroupType);
    } catch (error) {
      set({
        isLoadingDifferences: false,
        differenceError: error instanceof Error ? error.message : '获取差异列表失败',
      });
    }
  },

  setDifferences: (differences) => set({ differences }),

  groupDifferences: (groupType) => {
    const { differences } = get();
    let grouped: DifferenceGroup[] = [];

    switch (groupType) {
      case 'differenceType':
        grouped = groupByField(differences, 'differenceType', getDifferenceTypeName);
        break;
      case 'accountType':
        grouped = groupByField(differences, 'accountType', getAccountTypeName);
        break;
      case 'status':
        grouped = groupByField(differences, 'status', getStatusName);
        break;
      case 'date':
        grouped = groupByDate(differences);
        break;
      default:
        grouped = groupByField(differences, 'differenceType', getDifferenceTypeName);
    }

    set({ groupedDifferences: grouped, currentGroupType: groupType });
  },

  setCurrentGroupType: (groupType) => {
    set({ currentGroupType: groupType });
    get().groupDifferences(groupType);
  },

  updateDifferenceStatus: (id, status) => {
    const { differences } = get();
    const updatedDifferences = differences.map((item) =>
      item.id === id ? { ...item, status, updatedAt: new Date().toISOString() } : item
    );
    set({ differences: updatedDifferences });
    get().groupDifferences(get().currentGroupType);
  },

  selectedAttachment: null,
  isPreviewOpen: false,
  isLoadingAttachment: false,
  attachmentError: null,

  openAttachmentPreview: (attachment) => set({
    selectedAttachment: attachment,
    isPreviewOpen: true,
    attachmentError: null,
  }),

  closeAttachmentPreview: () => set({
    selectedAttachment: null,
    isPreviewOpen: false,
    attachmentError: null,
  }),

  setIsLoadingAttachment: (loading) => set({ isLoadingAttachment: loading }),

  setAttachmentError: (error) => set({ attachmentError: error }),

  selectedItems: [],
  processingRules: [],
  isLoadingRules: false,
  rulesError: null,
  isProcessingBatch: false,
  batchResult: null,

  toggleItemSelection: (id) => {
    const { selectedItems } = get();
    const isSelected = selectedItems.includes(id);
    set({
      selectedItems: isSelected
        ? selectedItems.filter((item) => item !== id)
        : [...selectedItems, id],
    });
  },

  selectAllItems: (ids) => set({ selectedItems: ids }),

  clearSelection: () => set({ selectedItems: [], batchResult: null }),

  fetchProcessingRules: async () => {
    set({ isLoadingRules: true, rulesError: null });
    try {
      const mockRules = mockApi.generateMockRules();
      set({ processingRules: mockRules, isLoadingRules: false });
    } catch (error) {
      set({
        isLoadingRules: false,
        rulesError: error instanceof Error ? error.message : '获取处理规则失败',
      });
    }
  },

  setProcessingRules: (rules) => set({ processingRules: rules }),

  setIsProcessingBatch: (processing) => set({ isProcessingBatch: processing }),

  setBatchResult: (result) => set({ batchResult: result }),

  applyBatchUpdate: (ids: string[], status: ProcessingStatus, result: BatchOperationResult) => {
    const { differences } = get();
    const processedIds = result.success ? ids : ids.filter((_, index) => index < result.processed);
    const updatedDifferences = differences.map((item) =>
      processedIds.includes(item.id) ? { ...item, status, updatedAt: new Date().toISOString() } : item
    );
    set({
      differences: updatedDifferences,
      selectedItems: result.success ? [] : ids,
      batchResult: result,
    });
    get().groupDifferences(get().currentGroupType);
  },

  toasts: [],

  addToast: (toast) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const newToast: ToastMessage = { ...toast, id };
    set({ toasts: [...get().toasts, newToast] });

    const duration = toast.duration || 3000;
    setTimeout(() => {
      get().removeToast(id);
    }, duration);
  },

  removeToast: (id) => {
    set({ toasts: get().toasts.filter((toast) => toast.id !== id) });
  },
}));
