import { create } from 'zustand';
import { Id, ReconciliationDifference, DifferenceGroup, ProcessingRule, VoucherAttachment } from '../types';

export interface FilterState {
  differenceFilters: {
    type?: string;
    severity?: string;
    status?: string;
    groupId?: Id;
    search?: string;
    startDate?: string;
    endDate?: string;
  };
  transactionFilters: {
    type?: string;
    source?: string;
    status?: string;
    search?: string;
    startDate?: string;
    endDate?: string;
  };
  attachmentFilters: {
    type?: string;
    status?: string;
    relatedEntityType?: 'transaction' | 'difference';
    relatedEntityId?: Id;
  };
  pagination: {
    page: number;
    pageSize: number;
  };
  sort: {
    sortBy: string;
    sortOrder: 'asc' | 'desc';
  };
}

export interface FilterActions {
  setDifferenceFilters: (filters: Partial<FilterState['differenceFilters']>) => void;
  setTransactionFilters: (filters: Partial<FilterState['transactionFilters']>) => void;
  setAttachmentFilters: (filters: Partial<FilterState['attachmentFilters']>) => void;
  setPagination: (pagination: Partial<FilterState['pagination']>) => void;
  setSort: (sort: Partial<FilterState['sort']>) => void;
  resetDifferenceFilters: () => void;
  resetTransactionFilters: () => void;
  resetAttachmentFilters: () => void;
}

const initialFilterState: FilterState = {
  differenceFilters: {},
  transactionFilters: {},
  attachmentFilters: {},
  pagination: {
    page: 1,
    pageSize: 20,
  },
  sort: {
    sortBy: 'createdAt',
    sortOrder: 'desc',
  },
};

export const useFilterStore = create<FilterState & FilterActions>((set) => ({
  ...initialFilterState,
  
  setDifferenceFilters: (filters) =>
    set((state) => ({
      differenceFilters: { ...state.differenceFilters, ...filters },
      pagination: { ...state.pagination, page: 1 },
    })),
  
  setTransactionFilters: (filters) =>
    set((state) => ({
      transactionFilters: { ...state.transactionFilters, ...filters },
      pagination: { ...state.pagination, page: 1 },
    })),
  
  setAttachmentFilters: (filters) =>
    set((state) => ({
      attachmentFilters: { ...state.attachmentFilters, ...filters },
    })),
  
  setPagination: (pagination) =>
    set((state) => ({
      pagination: { ...state.pagination, ...pagination },
    })),
  
  setSort: (sort) =>
    set((state) => ({
      sort: { ...state.sort, ...sort },
    })),
  
  resetDifferenceFilters: () =>
    set({
      differenceFilters: {},
      pagination: { ...initialFilterState.pagination },
    }),
  
  resetTransactionFilters: () =>
    set({
      transactionFilters: {},
      pagination: { ...initialFilterState.pagination },
    }),
  
  resetAttachmentFilters: () =>
    set({
      attachmentFilters: {},
    }),
}));
