import { create } from "zustand";

type Permissions = {
  canBatchClose: boolean;
  canBatchAssign: boolean;
  canExportAudit: boolean;
};

type InventoryExceptionFilter = {
  page?: number;
  pageSize?: number;
  status?: string;
  exceptionType?: string;
  warehouse?: string;
  keyword?: string;
};

type State = {
  selectedTask: string | null;
  filters: InventoryExceptionFilter;
  selectedIds: Set<string>;
  currentPageIds: Set<string>;
  permissions: Permissions;
  isLoading: boolean;
  error: string | null;

  setSelectedTask: (id: string | null) => void;
  setFilter: (key: keyof InventoryExceptionFilter, value: string | number | undefined) => void;
  setFilters: (filters: Partial<InventoryExceptionFilter>) => void;

  toggleSelection: (id: string) => void;
  togglePageSelection: (pageIds: string[]) => void;
  clearSelection: () => void;
  setCurrentPageIds: (ids: string[]) => void;
  getSelectedCount: () => number;

  setPermissions: (permissions: Permissions) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
};

const defaultPermissions: Permissions = {
  canBatchClose: false,
  canBatchAssign: false,
  canExportAudit: false,
};

export const useOpsStore = create<State>((set, get) => ({
  selectedTask: null,
  filters: { page: 1, pageSize: 10 },
  selectedIds: new Set(),
  currentPageIds: new Set(),
  permissions: defaultPermissions,
  isLoading: false,
  error: null,

  setSelectedTask: (id) => set({ selectedTask: id }),

  setFilter: (key, value) =>
    set((state) => ({
      filters: { ...state.filters, [key]: value },
    })),

  setFilters: (newFilters) =>
    set((state) => ({
      filters: { ...state.filters, ...newFilters },
    })),

  toggleSelection: (id) =>
    set((state) => {
      const newSelectedIds = new Set(state.selectedIds);
      if (newSelectedIds.has(id)) {
        newSelectedIds.delete(id);
      } else {
        newSelectedIds.add(id);
      }
      return { selectedIds: newSelectedIds };
    }),

  togglePageSelection: (pageIds) =>
    set((state) => {
      const newSelectedIds = new Set(state.selectedIds);
      const allPageSelected = pageIds.every((id) => newSelectedIds.has(id));

      if (allPageSelected) {
        pageIds.forEach((id) => newSelectedIds.delete(id));
      } else {
        pageIds.forEach((id) => newSelectedIds.add(id));
      }

      return { selectedIds: newSelectedIds };
    }),

  clearSelection: () => set({ selectedIds: new Set() }),

  setCurrentPageIds: (ids) => set({ currentPageIds: new Set(ids) }),

  getSelectedCount: () => get().selectedIds.size,

  setPermissions: (permissions) => set({ permissions }),

  setLoading: (loading) => set({ isLoading: loading }),

  setError: (error) => set({ error }),
}));
