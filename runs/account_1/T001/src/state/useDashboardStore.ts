import { create } from 'zustand';
import { ReconciliationDiff, Attachment, ProcessingRule } from '../types';

type Toast = {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  message: string;
  duration?: number;
};

type State = {
  selected: string | null;
  setSelected: (id: string | null) => void;

  selectedDiffIds: string[];
  toggleDiffSelection: (id: string) => void;
  selectAllDiffs: (ids: string[]) => void;
  clearDiffSelection: () => void;

  activeTab: 'transactions' | 'diffs' | 'groups' | 'rules';
  setActiveTab: (tab: State['activeTab']) => void;

  diffFilter: {
    status?: ReconciliationDiff['status'];
    diffType?: ReconciliationDiff['diffType'];
    groupId?: string;
    searchText?: string;
  };
  setDiffFilter: (filter: Partial<State['diffFilter']>) => void;

  previewAttachment: Attachment | null;
  setPreviewAttachment: (attachment: Attachment | null) => void;
  isPreviewModalOpen: boolean;
  setIsPreviewModalOpen: (open: boolean) => void;

  isCreateGroupModalOpen: boolean;
  setIsCreateGroupModalOpen: (open: boolean) => void;
  createGroupDiffs: ReconciliationDiff[];
  setCreateGroupDiffs: (diffs: ReconciliationDiff[]) => void;

  toasts: Toast[];
  addToast: (toast: Omit<Toast, 'id'>) => void;
  removeToast: (id: string) => void;

  selectedRuleIds: string[];
  toggleRuleSelection: (id: string) => void;
  selectAllRules: (ids: string[]) => void;
  clearRuleSelection: () => void;
};

export const useDashboardStore = create<State>((set) => ({
  selected: null,
  setSelected: (id) => set({ selected: id }),

  selectedDiffIds: [],
  toggleDiffSelection: (id) =>
    set((state) => ({
      selectedDiffIds: state.selectedDiffIds.includes(id)
        ? state.selectedDiffIds.filter((i) => i !== id)
        : [...state.selectedDiffIds, id],
    })),
  selectAllDiffs: (ids) => set({ selectedDiffIds: ids }),
  clearDiffSelection: () => set({ selectedDiffIds: [] }),

  activeTab: 'diffs',
  setActiveTab: (tab) => set({ activeTab: tab }),

  diffFilter: {},
  setDiffFilter: (filter) =>
    set((state) => ({
      diffFilter: { ...state.diffFilter, ...filter },
    })),

  previewAttachment: null,
  setPreviewAttachment: (attachment) => set({ previewAttachment: attachment }),
  isPreviewModalOpen: false,
  setIsPreviewModalOpen: (open) => set({ isPreviewModalOpen: open }),

  isCreateGroupModalOpen: false,
  setIsCreateGroupModalOpen: (open) => set({ isCreateGroupModalOpen: open }),
  createGroupDiffs: [],
  setCreateGroupDiffs: (diffs) => set({ createGroupDiffs: diffs }),

  toasts: [],
  addToast: (toast) => {
    const id = Date.now().toString();
    set((state) => ({
      toasts: [...state.toasts, { ...toast, id }],
    }));
    setTimeout(() => {
      set((state) => ({
        toasts: state.toasts.filter((t) => t.id !== id),
      }));
    }, toast.duration || 3000);
  },
  removeToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),

  selectedRuleIds: [],
  toggleRuleSelection: (id) =>
    set((state) => ({
      selectedRuleIds: state.selectedRuleIds.includes(id)
        ? state.selectedRuleIds.filter((i) => i !== id)
        : [...state.selectedRuleIds, id],
    })),
  selectAllRules: (ids) => set({ selectedRuleIds: ids }),
  clearRuleSelection: () => set({ selectedRuleIds: [] }),
}));
