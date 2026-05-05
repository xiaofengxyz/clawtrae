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

  describe('Pagination and Selection Fixes', () => {
    beforeEach(() => {
      const store = useInventoryStore();
      store.batches = [
        { id: 'batch-1', batchNo: 'B202401010001', productName: '笔记本电脑', productCode: 'PROD001', quantity: 100, unit: '个', warehouse: 'A仓', location: 'A-01', productionDate: '2024-01-01', expiryDate: '2025-01-01', status: 'normal', createTime: '2024-01-01', updateTime: '2024-01-01' },
        { id: 'batch-2', batchNo: 'B202401010002', productName: '无线鼠标', productCode: 'PROD002', quantity: 200, unit: '个', warehouse: 'B仓', location: 'B-01', productionDate: '2024-01-02', expiryDate: '2025-01-02', status: 'normal', createTime: '2024-01-02', updateTime: '2024-01-02' },
        { id: 'batch-3', batchNo: 'B202401010003', productName: '机械键盘', productCode: 'PROD003', quantity: 150, unit: '个', warehouse: 'A仓', location: 'A-02', productionDate: '2024-01-03', expiryDate: '2025-01-03', status: 'warning', createTime: '2024-01-03', updateTime: '2024-01-03' },
        { id: 'batch-4', batchNo: 'B202401010004', productName: '显示器', productCode: 'PROD004', quantity: 50, unit: '个', warehouse: 'C仓', location: 'C-01', productionDate: '2024-01-04', expiryDate: '2025-01-04', status: 'normal', createTime: '2024-01-04', updateTime: '2024-01-04' },
        { id: 'batch-5', batchNo: 'B202401010005', productName: '耳机', productCode: 'PROD005', quantity: 300, unit: '个', warehouse: 'A仓', location: 'A-01', productionDate: '2024-01-05', expiryDate: '2025-01-05', status: 'expired', createTime: '2024-01-05', updateTime: '2024-01-05' },
      ];
    });

    it('should update pagination total when filters are applied', () => {
      const store = useInventoryStore();
      
      expect(store.pagination.total).toBe(5);
      
      store.setFilters({ warehouse: 'A仓' });
      
      expect(store.pagination.total).toBe(3);
      expect(store.filteredBatches.length).toBe(3);
    });

    it('should reset pagination total when filters are cleared', () => {
      const store = useInventoryStore();
      
      store.setFilters({ warehouse: 'A仓' });
      expect(store.pagination.total).toBe(3);
      
      store.resetFilters();
      
      expect(store.pagination.total).toBe(5);
      expect(store.filteredBatches.length).toBe(5);
    });

    it('should adjust current page when filtered results have fewer pages', () => {
      const store = useInventoryStore();
      
      store.pagination.pageSize = 2;
      store.pagination.current = 3;
      
      expect(store.pagination.current).toBe(3);
      
      store.setFilters({ warehouse: 'A仓' });
      
      const totalPages = Math.ceil(3 / 2);
      expect(store.pagination.current).toBeLessThanOrEqual(totalPages);
      expect(store.pagination.current).toBe(2);
    });

    it('should remove selection of rows that are no longer visible after filtering', () => {
      const store = useInventoryStore();
      
      store.toggleBatchSelection('batch-1');
      store.toggleBatchSelection('batch-2');
      store.toggleBatchSelection('batch-3');
      
      expect(store.selectedBatchIds).toContain('batch-1');
      expect(store.selectedBatchIds).toContain('batch-2');
      expect(store.selectedBatchIds).toContain('batch-3');
      expect(store.selectedBatchIds.length).toBe(3);
      
      store.setFilters({ warehouse: 'A仓' });
      
      expect(store.selectedBatchIds).toContain('batch-1');
      expect(store.selectedBatchIds).not.toContain('batch-2');
      expect(store.selectedBatchIds).toContain('batch-3');
      expect(store.selectedBatchIds.length).toBe(2);
      
      const selectedBatches = store.getSelectedBatches();
      expect(selectedBatches.length).toBe(2);
      expect(selectedBatches.every(b => b.warehouse === 'A仓')).toBe(true);
    });

    it('should keep selection when filter does not exclude selected rows', () => {
      const store = useInventoryStore();
      
      store.toggleBatchSelection('batch-1');
      store.toggleBatchSelection('batch-3');
      
      expect(store.selectedBatchIds.length).toBe(2);
      
      store.setFilters({ warehouse: 'A仓' });
      
      expect(store.selectedBatchIds.length).toBe(2);
      expect(store.selectedBatchIds).toContain('batch-1');
      expect(store.selectedBatchIds).toContain('batch-3');
    });

    it('should clear all selections when filter excludes all selected rows', () => {
      const store = useInventoryStore();
      
      store.toggleBatchSelection('batch-2');
      store.toggleBatchSelection('batch-4');
      
      expect(store.selectedBatchIds.length).toBe(2);
      
      store.setFilters({ warehouse: 'A仓' });
      
      expect(store.selectedBatchIds.length).toBe(0);
      expect(store.getSelectedBatches().length).toBe(0);
    });
  });
});
