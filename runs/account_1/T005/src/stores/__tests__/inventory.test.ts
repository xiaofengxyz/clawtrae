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

  describe('Boundary Tests', () => {
    describe('Empty Data Tests', () => {
      it('should handle empty batches array correctly', () => {
        const store = useInventoryStore();
        
        expect(store.batches).toEqual([]);
        expect(store.filteredBatches).toEqual([]);
        expect(store.paginatedBatches).toEqual([]);
        expect(store.pagination.total).toBe(0);
      });

      it('should return empty array when getting selected batches with no selection', () => {
        const store = useInventoryStore();
        
        expect(store.getSelectedBatches()).toEqual([]);
      });

      it('should return undefined when getting non-existent batch', () => {
        const store = useInventoryStore();
        
        expect(store.getBatchById('non-existent')).toBeUndefined();
      });

      it('should return undefined when getting non-existent draft', () => {
        const store = useInventoryStore();
        
        expect(store.getDraftById('non-existent')).toBeUndefined();
      });
    });

    describe('Pagination Boundary Tests', () => {
      beforeEach(() => {
        setActivePinia(createPinia());
      });

      it('should not allow setting page to negative number', () => {
        const store = useInventoryStore();
        
        store.setPage(-5);
        expect(store.pagination.current).toBe(1);
      });

      it('should not allow setting page to zero', () => {
        const store = useInventoryStore();
        
        store.setPage(0);
        expect(store.pagination.current).toBe(1);
      });

      it('should reset to page 1 when page size changes', () => {
        const store = useInventoryStore();
        
        store.setPage(5);
        expect(store.pagination.current).toBe(5);
        
        store.setPageSize(20);
        expect(store.pagination.current).toBe(1);
      });

      it('should handle page size change to zero gracefully', () => {
        const store = useInventoryStore();
        
        store.pagination.pageSize = 0;
        store.pagination.current = 3;
        
        expect(store.pagination.current).toBe(3);
      });
    });

    describe('Filter Boundary Tests', () => {
      beforeEach(() => {
        setActivePinia(createPinia());
        const store = useInventoryStore();
        store.batches = [
          { id: 'batch-1', batchNo: 'B202401010001', productName: '笔记本电脑', productCode: 'PROD001', quantity: 100, unit: '个', warehouse: 'A仓', location: 'A-01', productionDate: '2024-01-01', expiryDate: '2025-01-01', status: 'normal', createTime: '2024-01-01', updateTime: '2024-01-01' },
          { id: 'batch-2', batchNo: 'B202401010002', productName: '无线鼠标', productCode: 'PROD002', quantity: 200, unit: '个', warehouse: 'B仓', location: 'B-01', productionDate: '2024-01-02', expiryDate: '2025-01-02', status: 'normal', createTime: '2024-01-02', updateTime: '2024-01-02' },
        ];
      });

      it('should return all results with empty filters', () => {
        const store = useInventoryStore();
        
        store.setFilters({});
        expect(store.filteredBatches.length).toBe(2);
      });

      it('should handle case-insensitive batchNo filter', () => {
        const store = useInventoryStore();
        
        store.setFilters({ batchNo: 'b2024' });
        expect(store.filteredBatches.length).toBe(2);
      });

      it('should handle case-insensitive productName filter', () => {
        const store = useInventoryStore();
        
        store.setFilters({ productName: '笔记本' });
        expect(store.filteredBatches.length).toBe(1);
        expect(store.filteredBatches[0].productName).toBe('笔记本电脑');
      });

      it('should return empty results when filter matches nothing', () => {
        const store = useInventoryStore();
        
        store.setFilters({ warehouse: 'NonExistentWarehouse' });
        expect(store.filteredBatches.length).toBe(0);
      });

      it('should handle status filter correctly', () => {
        const store = useInventoryStore();
        
        store.setFilters({ status: 'normal' });
        expect(store.filteredBatches.length).toBe(2);
      });

      it('should handle date range filtering', () => {
        const store = useInventoryStore();
        
        store.setFilters({ startDate: '2024-01-01', endDate: '2024-01-01' });
        expect(store.filteredBatches.length).toBe(1);
        expect(store.filteredBatches[0].id).toBe('batch-1');
      });

      it('should handle startDate only filtering', () => {
        const store = useInventoryStore();
        
        store.setFilters({ startDate: '2024-01-02' });
        expect(store.filteredBatches.length).toBe(1);
        expect(store.filteredBatches[0].id).toBe('batch-2');
      });

      it('should handle endDate only filtering', () => {
        const store = useInventoryStore();
        
        store.setFilters({ endDate: '2024-01-01' });
        expect(store.filteredBatches.length).toBe(1);
        expect(store.filteredBatches[0].id).toBe('batch-1');
      });
    });

    describe('Draft Operations Boundary Tests', () => {
      beforeEach(() => {
        setActivePinia(createPinia());
        mockLocalStorage.clear();
        vi.clearAllMocks();
      });

      it('should return null when updating non-existent draft', () => {
        const store = useInventoryStore();
        
        const result = store.updateDraft('non-existent', { title: 'Updated Title' });
        expect(result).toBeNull();
      });

      it('should return null when submitting non-existent draft', () => {
        const store = useInventoryStore();
        
        const result = store.submitDraft('non-existent');
        expect(result).toBeNull();
      });

      it('should create draft with empty items', () => {
        const store = useInventoryStore();
        
        const draft = store.createDraft('Empty Items Draft', [], 'A仓', 'B仓');
        expect(draft).toBeDefined();
        expect(draft.items.length).toBe(0);
      });

      it('should create draft without remark', () => {
        const store = useInventoryStore();
        
        const draft = store.createDraft('No Remark Draft', [], 'A仓', 'B仓');
        expect(draft.remark).toBeUndefined();
      });

      it('should update draft correctly', () => {
        const store = useInventoryStore();
        
        const draft = store.createDraft('Original Title', [], 'A仓', 'B仓', 'Original remark');
        const updated = store.updateDraft(draft.id, {
          title: 'Updated Title',
          fromWarehouse: 'C仓',
          toWarehouse: 'D仓',
          remark: 'Updated remark',
        });
        
        expect(updated).not.toBeNull();
        expect(updated?.title).toBe('Updated Title');
        expect(updated?.fromWarehouse).toBe('C仓');
        expect(updated?.toWarehouse).toBe('D仓');
        expect(updated?.remark).toBe('Updated remark');
        expect(updated?.updateTime).not.toEqual(draft.updateTime);
      });

      it('should get draft by id', () => {
        const store = useInventoryStore();
        
        const draft = store.createDraft('Test Draft', [], 'A仓', 'B仓');
        const found = store.getDraftById(draft.id);
        
        expect(found).toBeDefined();
        expect(found?.id).toBe(draft.id);
        expect(found?.title).toBe('Test Draft');
      });
    });

    describe('Selection Boundary Tests', () => {
      beforeEach(() => {
        setActivePinia(createPinia());
      });

      it('should handle toggling same id multiple times', () => {
        const store = useInventoryStore();
        
        store.toggleBatchSelection('batch-1');
        expect(store.selectedBatchIds).toContain('batch-1');
        
        store.toggleBatchSelection('batch-1');
        expect(store.selectedBatchIds).not.toContain('batch-1');
        
        store.toggleBatchSelection('batch-1');
        expect(store.selectedBatchIds).toContain('batch-1');
      });

      it('should clear selection when empty array', () => {
        const store = useInventoryStore();
        
        store.toggleBatchSelection('batch-1');
        store.toggleBatchSelection('batch-2');
        expect(store.selectedBatchIds.length).toBe(2);
        
        store.clearSelection();
        expect(store.selectedBatchIds.length).toBe(0);
      });

      it('should handle clearSelection on empty selection', () => {
        const store = useInventoryStore();
        
        expect(store.selectedBatchIds.length).toBe(0);
        store.clearSelection();
        expect(store.selectedBatchIds.length).toBe(0);
      });
    });

    describe('LocalStorage Error Tests', () => {
      beforeEach(() => {
        setActivePinia(createPinia());
        mockLocalStorage.clear();
        vi.clearAllMocks();
      });

      it('should handle localStorage getItem error gracefully', () => {
        const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        
        mockLocalStorage.getItem.mockImplementationOnce(() => {
          throw new Error('Storage read error');
        });
        
        expect(() => {
          setActivePinia(createPinia());
          useInventoryStore();
        }).not.toThrow();
        
        consoleErrorSpy.mockRestore();
      });

      it('should handle localStorage setItem error gracefully', () => {
        const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        
        mockLocalStorage.setItem.mockImplementationOnce(() => {
          throw new Error('Storage write error');
        });
        
        const store = useInventoryStore();
        
        expect(() => {
          store.createDraft('Test Draft', [], 'A仓', 'B仓');
        }).not.toThrow();
        
        consoleErrorSpy.mockRestore();
      });

      it('should handle invalid JSON in localStorage', () => {
        const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        
        mockLocalStorage.getItem.mockReturnValueOnce('invalid json {{{');
        
        setActivePinia(createPinia());
        const store = useInventoryStore();
        
        expect(store.drafts).toBeDefined();
        
        consoleErrorSpy.mockRestore();
      });
    });

    describe('Async Load Tests', () => {
      beforeEach(() => {
        setActivePinia(createPinia());
        vi.useFakeTimers();
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      it('should set loading state when loading batches', async () => {
        const store = useInventoryStore();
        
        expect(store.loading).toBe(false);
        
        const loadPromise = store.asyncLoadBatches(10);
        
        expect(store.loading).toBe(true);
        
        vi.runAllTimers();
        await loadPromise;
        
        expect(store.loading).toBe(false);
        expect(store.batches.length).toBe(10);
      });

      it('should load default 50 batches when count not specified', async () => {
        const store = useInventoryStore();
        
        const loadPromise = store.asyncLoadBatches();
        
        vi.runAllTimers();
        await loadPromise;
        
        expect(store.batches.length).toBe(50);
      });

      it('should update pagination total after loading batches', async () => {
        const store = useInventoryStore();
        
        const loadPromise = store.asyncLoadBatches(25);
        
        vi.runAllTimers();
        await loadPromise;
        
        expect(store.pagination.total).toBe(25);
      });
    });
  });
});
