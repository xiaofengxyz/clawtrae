import { describe, it, expect, beforeEach, vi } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import { useInventoryStore } from '../inventory';

const mockLocalStorage = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: vi.fn((key: string) => store[key] || null),
    setItem: vi.fn((key: string, value: string) => {
      store[key] = value.toString();
    }),
    removeItem: vi.fn((key: string) => {
      delete store[key];
    }),
    clear: vi.fn(() => {
      store = {};
    }),
  };
})();

Object.defineProperty(window, 'localStorage', {
  value: mockLocalStorage,
});

describe('Inventory Store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mockLocalStorage.clear();
    vi.clearAllMocks();
  });

  it('should initialize with default state', () => {
    const store = useInventoryStore();
    
    expect(store.batches).toEqual([]);
    expect(store.selectedBatch).toBeNull();
    expect(store.selectedBatchIds).toEqual([]);
    expect(store.pagination).toEqual({
      current: 1,
      pageSize: 10,
      total: 0,
    });
  });

  it('should select a batch', () => {
    const store = useInventoryStore();
    
    store.selectBatch('batch-1');
    expect(store.selectedBatch).toBe('batch-1');
    
    store.selectBatch(null);
    expect(store.selectedBatch).toBeNull();
  });

  it('should toggle batch selection', () => {
    const store = useInventoryStore();
    
    store.toggleBatchSelection('batch-1');
    expect(store.selectedBatchIds).toContain('batch-1');
    
    store.toggleBatchSelection('batch-1');
    expect(store.selectedBatchIds).not.toContain('batch-1');
  });

  it('should clear all selections', () => {
    const store = useInventoryStore();
    
    store.toggleBatchSelection('batch-1');
    store.toggleBatchSelection('batch-2');
    expect(store.selectedBatchIds.length).toBe(2);
    
    store.clearSelection();
    expect(store.selectedBatchIds).toEqual([]);
  });

  it('should set pagination page', () => {
    const store = useInventoryStore();
    
    store.setPage(3);
    expect(store.pagination.current).toBe(3);
    
    store.setPage(0);
    expect(store.pagination.current).toBe(3);
  });

  it('should set page size and reset to page 1', () => {
    const store = useInventoryStore();
    
    store.setPage(3);
    store.setPageSize(20);
    
    expect(store.pagination.pageSize).toBe(20);
    expect(store.pagination.current).toBe(1);
  });

  it('should return correct status text', () => {
    const store = useInventoryStore();
    
    expect(store.statusText('normal')).toBe('正常');
    expect(store.statusText('warning')).toBe('即将过期');
    expect(store.statusText('expired')).toBe('已过期');
    expect(store.statusText('unknown')).toBe('unknown');
  });

  it('should return correct status class', () => {
    const store = useInventoryStore();
    
    expect(store.statusClass('normal')).toBe('status-normal');
    expect(store.statusClass('warning')).toBe('status-warning');
    expect(store.statusClass('expired')).toBe('status-expired');
    expect(store.statusClass('unknown')).toBe('');
  });

  it('should return correct draft status text', () => {
    const store = useInventoryStore();
    
    expect(store.draftStatusText('draft')).toBe('草稿');
    expect(store.draftStatusText('pending')).toBe('待审批');
    expect(store.draftStatusText('approved')).toBe('已通过');
    expect(store.draftStatusText('rejected')).toBe('已拒绝');
    expect(store.draftStatusText('unknown')).toBe('unknown');
  });

  it('should create a draft and save to localStorage', () => {
    const store = useInventoryStore();
    
    const draft = store.createDraft(
      'Test Draft',
      [
        {
          batchId: 'batch-1',
          batchNo: 'B202401010001',
          productName: 'Test Product',
          productCode: 'TEST001',
          quantity: 10,
          unit: '个',
          fromWarehouse: 'A仓',
          toWarehouse: 'B仓',
        },
      ],
      'A仓',
      'B仓',
      'Test remark'
    );
    
    expect(draft).toBeDefined();
    expect(draft.title).toBe('Test Draft');
    expect(draft.status).toBe('draft');
    expect(store.drafts.length).toBeGreaterThan(0);
    expect(mockLocalStorage.setItem).toHaveBeenCalled();
  });

  it('should submit a draft', () => {
    const store = useInventoryStore();
    
    const draft = store.createDraft(
      'Test Draft',
      [],
      'A仓',
      'B仓'
    );
    
    const submitted = store.submitDraft(draft.id);
    
    expect(submitted).not.toBeNull();
    expect(submitted?.status).toBe('pending');
  });

  it('should delete a draft', () => {
    const store = useInventoryStore();
    
    const draft = store.createDraft(
      'Test Draft',
      [],
      'A仓',
      'B仓'
    );
    
    const initialCount = store.drafts.length;
    const result = store.deleteDraft(draft.id);
    
    expect(result).toBe(true);
    expect(store.drafts.length).toBe(initialCount - 1);
  });

  it('should return false when deleting non-existent draft', () => {
    const store = useInventoryStore();
    
    const result = store.deleteDraft('non-existent-id');
    
    expect(result).toBe(false);
  });
});
