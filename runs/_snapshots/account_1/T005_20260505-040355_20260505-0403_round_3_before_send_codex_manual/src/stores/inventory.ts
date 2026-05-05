import { defineStore } from 'pinia';
import { ref, computed, watch, type Ref } from 'vue';
import type { InventoryBatch, TransferDraft, TransferItem, BatchFilter, Pagination } from '@/types';
import { generateMockInventoryBatches, generateMockTransferDrafts } from '@/utils/mockData';

const DRAFT_STORAGE_KEY = 'transfer_drafts';

function loadDraftsFromStorage(): TransferDraft[] {
  try {
    const stored = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch (e) {
    console.error('Failed to load drafts from localStorage:', e);
  }
  return generateMockTransferDrafts(5);
}

function saveDraftsToStorage(drafts: TransferDraft[]) {
  try {
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(drafts));
  } catch (e) {
    console.error('Failed to save drafts to localStorage:', e);
  }
}

export const useInventoryStore = defineStore('inventory', () => {
  const batches = ref<InventoryBatch[]>([]);
  const drafts = ref<TransferDraft[]>(loadDraftsFromStorage());
  const loading = ref(false);
  const error = ref<string | null>(null);
  
  const selectedBatch = ref<string | null>(null);
  const selectedBatchIds = ref<string[]>([]);
  const filters = ref<BatchFilter>({});
  const pagination = ref<Pagination>({
    current: 1,
    pageSize: 10,
    total: 0,
  });

  const filteredBatches = computed(() => {
    let result = [...batches.value];
    
    if (filters.value.batchNo) {
      const searchTerm = filters.value.batchNo.toLowerCase();
      result = result.filter(b => b.batchNo.toLowerCase().includes(searchTerm));
    }
    
    if (filters.value.productName) {
      const searchTerm = filters.value.productName.toLowerCase();
      result = result.filter(b => b.productName.toLowerCase().includes(searchTerm));
    }
    
    if (filters.value.warehouse) {
      result = result.filter(b => b.warehouse === filters.value.warehouse);
    }
    
    if (filters.value.status) {
      result = result.filter(b => b.status === filters.value.status);
    }
    
    if (filters.value.startDate) {
      result = result.filter(b => b.productionDate >= filters.value.startDate!);
    }
    
    if (filters.value.endDate) {
      result = result.filter(b => b.productionDate <= filters.value.endDate!);
    }
    
    return result;
  });

  const paginatedBatches = computed(() => {
    const start = (pagination.value.current - 1) * pagination.value.pageSize;
    const end = start + pagination.value.pageSize;
    return filteredBatches.value.slice(start, end);
  });

  watch(
    () => filteredBatches.value,
    (newFilteredBatches) => {
      pagination.value.total = newFilteredBatches.length;
      
      const totalPages = Math.ceil(newFilteredBatches.length / pagination.value.pageSize);
      if (pagination.value.current > totalPages && totalPages > 0) {
        pagination.value.current = totalPages;
      } else if (totalPages === 0) {
        pagination.value.current = 1;
      }
      
      const filteredBatchIds = newFilteredBatches.map(b => b.id);
      selectedBatchIds.value = selectedBatchIds.value.filter(id => 
        filteredBatchIds.includes(id)
      );
    }
  );

  const statusMap: Record<string, { label: string; class: string }> = {
    normal: { label: '正常', class: 'status-normal' },
    warning: { label: '即将过期', class: 'status-warning' },
    expired: { label: '已过期', class: 'status-expired' },
  };

  const statusText = (status: string): string => statusMap[status]?.label || status;
  const statusClass = (status: string): string => statusMap[status]?.class || '';

  const asyncLoadBatches = async (count: number = 50) => {
    loading.value = true;
    error.value = null;
    
    try {
      await new Promise(resolve => setTimeout(resolve, 500));
      batches.value = generateMockInventoryBatches(count);
    } catch (e) {
      error.value = e instanceof Error ? e.message : '加载批次数据失败';
      console.error('Failed to load batches:', e);
    } finally {
      loading.value = false;
    }
  };

  const selectBatch = (id: string | null) => {
    selectedBatch.value = id;
  };

  const toggleBatchSelection = (id: string) => {
    const index = selectedBatchIds.value.indexOf(id);
    if (index > -1) {
      selectedBatchIds.value.splice(index, 1);
    } else {
      selectedBatchIds.value.push(id);
    }
  };

  const clearSelection = () => {
    selectedBatchIds.value = [];
  };

  const setFilters = (newFilters: BatchFilter) => {
    filters.value = { ...newFilters };
    pagination.value.current = 1;
  };

  const resetFilters = () => {
    filters.value = {};
    pagination.value.current = 1;
  };

  const setPage = (page: number) => {
    if (page >= 1) {
      pagination.value.current = page;
    }
  };

  const setPageSize = (size: number) => {
    pagination.value.pageSize = size;
    pagination.value.current = 1;
  };

  const getBatchById = (id: string): InventoryBatch | undefined => {
    return batches.value.find(b => b.id === id);
  };

  const getSelectedBatches = (): InventoryBatch[] => {
    return selectedBatchIds.value
      .map(id => getBatchById(id))
      .filter((b): b is InventoryBatch => b !== undefined);
  };

  const draftStatusMap: Record<string, { label: string; class: string }> = {
    draft: { label: '草稿', class: 'draft-draft' },
    pending: { label: '待审批', class: 'draft-pending' },
    approved: { label: '已通过', class: 'draft-approved' },
    rejected: { label: '已拒绝', class: 'draft-rejected' },
  };

  const draftStatusText = (status: string): string => draftStatusMap[status]?.label || status;
  const draftStatusClass = (status: string): string => draftStatusMap[status]?.class || '';

  const createDraft = (
    title: string,
    items: TransferItem[],
    fromWarehouse: string,
    toWarehouse: string,
    remark?: string
  ): TransferDraft => {
    const now = new Date().toISOString();
    const draft: TransferDraft = {
      id: `draft-${Date.now()}`,
      title,
      items,
      fromWarehouse,
      toWarehouse,
      status: 'draft',
      createTime: now,
      updateTime: now,
      remark,
    };
    
    drafts.value.unshift(draft);
    saveDraftsToStorage(drafts.value);
    return draft;
  };

  const updateDraft = (
    id: string,
    updates: Partial<Omit<TransferDraft, 'id' | 'createTime'>>
  ): TransferDraft | null => {
    const index = drafts.value.findIndex(d => d.id === id);
    if (index === -1) return null;
    
    const now = new Date().toISOString();
    drafts.value[index] = {
      ...drafts.value[index],
      ...updates,
      updateTime: now,
    };
    
    saveDraftsToStorage(drafts.value);
    return drafts.value[index];
  };

  const submitDraft = (id: string): TransferDraft | null => {
    return updateDraft(id, { status: 'pending' });
  };

  const deleteDraft = (id: string): boolean => {
    const index = drafts.value.findIndex(d => d.id === id);
    if (index === -1) return false;
    
    drafts.value.splice(index, 1);
    saveDraftsToStorage(drafts.value);
    return true;
  };

  const getDraftById = (id: string): TransferDraft | undefined => {
    return drafts.value.find(d => d.id === id);
  };

  return {
    batches,
    drafts,
    loading,
    error,
    selectedBatch,
    selectedBatchIds,
    filters,
    pagination,
    filteredBatches,
    paginatedBatches,
    statusText,
    statusClass,
    draftStatusText,
    draftStatusClass,
    asyncLoadBatches,
    selectBatch,
    toggleBatchSelection,
    clearSelection,
    setFilters,
    resetFilters,
    setPage,
    setPageSize,
    getBatchById,
    getSelectedBatches,
    createDraft,
    updateDraft,
    submitDraft,
    deleteDraft,
    getDraftById,
  };
});
