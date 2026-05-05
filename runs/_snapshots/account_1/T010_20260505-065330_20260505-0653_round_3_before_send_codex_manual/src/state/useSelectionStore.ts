import { create } from 'zustand';
import { Id, ReconciliationDifference, DifferenceGroup, AttachmentPreview } from '../types';

export interface SelectionState {
  selectedDifferenceIds: Id[];
  selectedTransactionIds: Id[];
  selectedAttachmentIds: Id[];
  selectedGroupId?: Id;
  selectedRuleId?: Id;
  previewAttachment?: AttachmentPreview;
}

export interface SelectionActions {
  selectDifference: (id: Id) => void;
  deselectDifference: (id: Id) => void;
  toggleDifferenceSelection: (id: Id) => void;
  selectAllDifferences: (ids: Id[]) => void;
  deselectAllDifferences: () => void;
  isDifferenceSelected: (id: Id) => boolean;
  
  selectTransaction: (id: Id) => void;
  deselectTransaction: (id: Id) => void;
  toggleTransactionSelection: (id: Id) => void;
  selectAllTransactions: (ids: Id[]) => void;
  deselectAllTransactions: () => void;
  isTransactionSelected: (id: Id) => boolean;
  
  selectAttachment: (id: Id) => void;
  deselectAttachment: (id: Id) => void;
  toggleAttachmentSelection: (id: Id) => void;
  selectAllAttachments: (ids: Id[]) => void;
  deselectAllAttachments: () => void;
  isAttachmentSelected: (id: Id) => boolean;
  
  setSelectedGroup: (id?: Id) => void;
  setSelectedRule: (id?: Id) => void;
  setPreviewAttachment: (attachment?: AttachmentPreview) => void;
  closePreview: () => void;
}

const initialSelectionState: SelectionState = {
  selectedDifferenceIds: [],
  selectedTransactionIds: [],
  selectedAttachmentIds: [],
};

export const useSelectionStore = create<SelectionState & SelectionActions>((set, get) => ({
  ...initialSelectionState,
  
  selectDifference: (id) =>
    set((state) => ({
      selectedDifferenceIds: [...state.selectedDifferenceIds, id],
    })),
  
  deselectDifference: (id) =>
    set((state) => ({
      selectedDifferenceIds: state.selectedDifferenceIds.filter((i) => i !== id),
    })),
  
  toggleDifferenceSelection: (id) =>
    set((state) => ({
      selectedDifferenceIds: state.selectedDifferenceIds.includes(id)
        ? state.selectedDifferenceIds.filter((i) => i !== id)
        : [...state.selectedDifferenceIds, id],
    })),
  
  selectAllDifferences: (ids) =>
    set({ selectedDifferenceIds: ids }),
  
  deselectAllDifferences: () =>
    set({ selectedDifferenceIds: [] }),
  
  isDifferenceSelected: (id) => get().selectedDifferenceIds.includes(id),
  
  selectTransaction: (id) =>
    set((state) => ({
      selectedTransactionIds: [...state.selectedTransactionIds, id],
    })),
  
  deselectTransaction: (id) =>
    set((state) => ({
      selectedTransactionIds: state.selectedTransactionIds.filter((i) => i !== id),
    })),
  
  toggleTransactionSelection: (id) =>
    set((state) => ({
      selectedTransactionIds: state.selectedTransactionIds.includes(id)
        ? state.selectedTransactionIds.filter((i) => i !== id)
        : [...state.selectedTransactionIds, id],
    })),
  
  selectAllTransactions: (ids) =>
    set({ selectedTransactionIds: ids }),
  
  deselectAllTransactions: () =>
    set({ selectedTransactionIds: [] }),
  
  isTransactionSelected: (id) => get().selectedTransactionIds.includes(id),
  
  selectAttachment: (id) =>
    set((state) => ({
      selectedAttachmentIds: [...state.selectedAttachmentIds, id],
    })),
  
  deselectAttachment: (id) =>
    set((state) => ({
      selectedAttachmentIds: state.selectedAttachmentIds.filter((i) => i !== id),
    })),
  
  toggleAttachmentSelection: (id) =>
    set((state) => ({
      selectedAttachmentIds: state.selectedAttachmentIds.includes(id)
        ? state.selectedAttachmentIds.filter((i) => i !== id)
        : [...state.selectedAttachmentIds, id],
    })),
  
  selectAllAttachments: (ids) =>
    set({ selectedAttachmentIds: ids }),
  
  deselectAllAttachments: () =>
    set({ selectedAttachmentIds: [] }),
  
  isAttachmentSelected: (id) => get().selectedAttachmentIds.includes(id),
  
  setSelectedGroup: (id) =>
    set({ selectedGroupId: id }),
  
  setSelectedRule: (id) =>
    set({ selectedRuleId: id }),
  
  setPreviewAttachment: (attachment) =>
    set({ previewAttachment: attachment }),
  
  closePreview: () =>
    set({ previewAttachment: undefined }),
}));
