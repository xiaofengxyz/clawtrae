import { setActivePinia, createPinia } from 'pinia';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useInventoryStore } from '@/stores/inventory';
import { generateMockData, createMockPaginatedResponse } from '@/mocks/inventoryMock';

describe('inventory store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  describe('表格状态测试', () => {
    it('应该有正确的初始状态', () => {
      const store = useInventoryStore();
      
      expect(store.currentPage).toBe(1);
      expect(store.pageSize).toBe(10);
      expect(store.total).toBe(0);
      expect(store.list).toEqual([]);
      expect(store.loading).toBe(false);
      expect(store.filters).toEqual({
        productName: '',
        warehouse: '',
        status: ''
      });
      expect(store.selectedIds.size).toBe(0);
    });

    it('应该正确获取数据列表', async () => {
      const store = useInventoryStore();
      
      await store.fetchList();
      
      expect(store.loading).toBe(false);
      expect(store.total).toBe(50);
      expect(store.list.length).toBe(10);
      expect(store.list[0].id).toBe('batch-1');
    });

    it('应该正确处理分页切换', async () => {
      const store = useInventoryStore();
      
      await store.fetchList();
      expect(store.currentPage).toBe(1);
      expect(store.list[0].id).toBe('batch-1');
      
      await store.changePage(2);
      expect(store.currentPage).toBe(2);
      expect(store.list[0].id).toBe('batch-11');
      
      await store.changePage(3);
      expect(store.currentPage).toBe(3);
      expect(store.list[0].id).toBe('batch-21');
    });

    it('切换页码时不应该清空已选择的项', async () => {
      const store = useInventoryStore();
      
      await store.fetchList();
      store.toggleSelection('batch-1');
      store.toggleSelection('batch-2');
      expect(store.totalSelectedCount).toBe(2);
      
      await store.changePage(2);
      expect(store.currentPage).toBe(2);
      expect(store.totalSelectedCount).toBe(2);
      expect(store.selectedIds.has('batch-1')).toBe(true);
      expect(store.selectedIds.has('batch-2')).toBe(true);
    });

    it('应该正确切换每页数量', async () => {
      const store = useInventoryStore();
      
      await store.fetchList();
      expect(store.pageSize).toBe(10);
      
      await store.changePageSize(20);
      expect(store.pageSize).toBe(20);
      expect(store.currentPage).toBe(1);
      expect(store.list.length).toBe(20);
    });

    it('切换每页数量时应该清空选择并重置到第一页', async () => {
      const store = useInventoryStore();
      
      await store.fetchList();
      store.toggleSelection('batch-1');
      expect(store.totalSelectedCount).toBe(1);
      
      await store.changePage(2);
      store.toggleSelection('batch-11');
      expect(store.totalSelectedCount).toBe(2);
      
      await store.changePageSize(20);
      expect(store.currentPage).toBe(1);
      expect(store.totalSelectedCount).toBe(0);
    });
  });

  describe('筛选功能测试', () => {
    it('应该正确应用产品名称筛选', async () => {
      const store = useInventoryStore();
      
      await store.applyFilters({
        productName: '钢材',
        warehouse: '',
        status: ''
      });
      
      expect(store.filters.productName).toBe('钢材');
      expect(store.currentPage).toBe(1);
      expect(store.total).toBeLessThan(50);
      expect(store.list.every(item => item.productName.includes('钢材'))).toBe(true);
    });

    it('应该正确应用仓库筛选', async () => {
      const store = useInventoryStore();
      
      await store.applyFilters({
        productName: '',
        warehouse: '仓库1',
        status: ''
      });
      
      expect(store.filters.warehouse).toBe('仓库1');
      expect(store.list.every(item => item.warehouse === '仓库1')).toBe(true);
    });

    it('应该正确应用状态筛选', async () => {
      const store = useInventoryStore();
      
      await store.applyFilters({
        productName: '',
        warehouse: '',
        status: '在库'
      });
      
      expect(store.filters.status).toBe('在库');
      expect(store.list.every(item => item.status === '在库')).toBe(true);
    });

    it('应用筛选时应该清空选择并重置到第一页', async () => {
      const store = useInventoryStore();
      
      await store.fetchList();
      store.toggleSelection('batch-1');
      store.toggleSelection('batch-2');
      expect(store.totalSelectedCount).toBe(2);
      
      await store.changePage(2);
      expect(store.currentPage).toBe(2);
      
      await store.applyFilters({
        productName: '钢材',
        warehouse: '',
        status: ''
      });
      
      expect(store.currentPage).toBe(1);
      expect(store.totalSelectedCount).toBe(0);
    });

    it('应该正确组合多个筛选条件', async () => {
      const store = useInventoryStore();
      
      await store.applyFilters({
        productName: '钢材',
        warehouse: '仓库1',
        status: ''
      });
      
      expect(store.list.every(item => 
        item.productName.includes('钢材') && item.warehouse === '仓库1'
      )).toBe(true);
    });
  });

  describe('跨页选择功能测试', () => {
    it('应该正确切换单个选择状态', async () => {
      const store = useInventoryStore();
      
      await store.fetchList();
      
      store.toggleSelection('batch-1');
      expect(store.selectedIds.has('batch-1')).toBe(true);
      expect(store.totalSelectedCount).toBe(1);
      
      store.toggleSelection('batch-1');
      expect(store.selectedIds.has('batch-1')).toBe(false);
      expect(store.totalSelectedCount).toBe(0);
    });

    it('应该支持跨页选择', async () => {
      const store = useInventoryStore();
      
      await store.fetchList();
      store.toggleSelection('batch-1');
      store.toggleSelection('batch-2');
      expect(store.totalSelectedCount).toBe(2);
      
      await store.changePage(2);
      store.toggleSelection('batch-11');
      store.toggleSelection('batch-12');
      expect(store.totalSelectedCount).toBe(4);
      
      expect(store.selectedIds.has('batch-1')).toBe(true);
      expect(store.selectedIds.has('batch-2')).toBe(true);
      expect(store.selectedIds.has('batch-11')).toBe(true);
      expect(store.selectedIds.has('batch-12')).toBe(true);
    });

    it('应该正确计算当前页选中数量', async () => {
      const store = useInventoryStore();
      
      await store.fetchList();
      store.toggleSelection('batch-1');
      store.toggleSelection('batch-2');
      expect(store.currentPageSelectedCount).toBe(2);
      
      await store.changePage(2);
      expect(store.currentPageSelectedCount).toBe(0);
      
      store.toggleSelection('batch-11');
      expect(store.currentPageSelectedCount).toBe(1);
    });

    it('应该正确切换当前页全选', async () => {
      const store = useInventoryStore();
      
      await store.fetchList();
      expect(store.isCurrentPageAllSelected).toBe(false);
      
      store.toggleCurrentPageSelection();
      expect(store.isCurrentPageAllSelected).toBe(true);
      expect(store.currentPageSelectedCount).toBe(10);
      expect(store.totalSelectedCount).toBe(10);
      
      store.toggleCurrentPageSelection();
      expect(store.isCurrentPageAllSelected).toBe(false);
      expect(store.currentPageSelectedCount).toBe(0);
      expect(store.totalSelectedCount).toBe(0);
    });

    it('应该正确处理部分选中状态（indeterminate）', async () => {
      const store = useInventoryStore();
      
      await store.fetchList();
      expect(store.isCurrentPageIndeterminate).toBe(false);
      
      store.toggleSelection('batch-1');
      expect(store.isCurrentPageIndeterminate).toBe(true);
      expect(store.isCurrentPageAllSelected).toBe(false);
      
      store.toggleCurrentPageSelection();
      expect(store.isCurrentPageIndeterminate).toBe(false);
      expect(store.isCurrentPageAllSelected).toBe(true);
    });

    it('跨页时应该保持总选中数量正确', async () => {
      const store = useInventoryStore();
      
      await store.fetchList();
      store.toggleSelection('batch-1');
      store.toggleSelection('batch-2');
      
      await store.changePage(2);
      store.toggleSelection('batch-11');
      
      await store.changePage(3);
      store.toggleSelection('batch-21');
      store.toggleSelection('batch-22');
      
      expect(store.totalSelectedCount).toBe(5);
      expect(store.selectedIds.size).toBe(5);
    });

    it('应该正确清空所有选择', async () => {
      const store = useInventoryStore();
      
      await store.fetchList();
      store.toggleSelection('batch-1');
      store.toggleSelection('batch-2');
      
      await store.changePage(2);
      store.toggleSelection('batch-11');
      
      expect(store.totalSelectedCount).toBe(3);
      
      store.clearSelection();
      expect(store.totalSelectedCount).toBe(0);
      expect(store.selectedIds.size).toBe(0);
    });

    it('应该正确获取所有选中的ID', async () => {
      const store = useInventoryStore();
      
      await store.fetchList();
      store.toggleSelection('batch-1');
      store.toggleSelection('batch-3');
      store.toggleSelection('batch-5');
      
      const selectedIds = store.getSelectedIds();
      expect(selectedIds.length).toBe(3);
      expect(selectedIds.includes('batch-1')).toBe(true);
      expect(selectedIds.includes('batch-3')).toBe(true);
      expect(selectedIds.includes('batch-5')).toBe(true);
    });
  });

  describe('草稿恢复（选择状态持久化）测试', () => {
    it('选择状态应该在分页切换时保持', async () => {
      const store = useInventoryStore();
      
      await store.fetchList();
      store.toggleSelection('batch-1');
      store.toggleSelection('batch-2');
      
      await store.changePage(2);
      store.toggleSelection('batch-11');
      
      await store.changePage(1);
      expect(store.totalSelectedCount).toBe(3);
      expect(store.selectedIds.has('batch-1')).toBe(true);
      expect(store.selectedIds.has('batch-2')).toBe(true);
      expect(store.selectedIds.has('batch-11')).toBe(true);
    });

    it('选择状态应该在重新获取数据时保持', async () => {
      const store = useInventoryStore();
      
      await store.fetchList();
      store.toggleSelection('batch-1');
      store.toggleSelection('batch-2');
      expect(store.totalSelectedCount).toBe(2);
      
      await store.fetchList();
      expect(store.totalSelectedCount).toBe(2);
      expect(store.selectedIds.has('batch-1')).toBe(true);
      expect(store.selectedIds.has('batch-2')).toBe(true);
    });

    it('切换页码时应该正确显示已选中的项', async () => {
      const store = useInventoryStore();
      
      await store.fetchList();
      store.toggleSelection('batch-1');
      store.toggleSelection('batch-2');
      
      await store.changePage(2);
      store.toggleSelection('batch-11');
      
      await store.changePage(1);
      expect(store.currentPageSelectedCount).toBe(2);
      expect(store.list.filter(item => store.selectedIds.has(item.id)).length).toBe(2);
      
      await store.changePage(2);
      expect(store.currentPageSelectedCount).toBe(1);
      expect(store.list.filter(item => store.selectedIds.has(item.id)).length).toBe(1);
    });

    it('筛选后应该清空选择状态（避免选择不存在的数据）', async () => {
      const store = useInventoryStore();
      
      await store.fetchList();
      store.toggleSelection('batch-1');
      store.toggleSelection('batch-2');
      store.toggleSelection('batch-3');
      expect(store.totalSelectedCount).toBe(3);
      
      await store.applyFilters({
        productName: '不存在的产品',
        warehouse: '',
        status: ''
      });
      
      expect(store.totalSelectedCount).toBe(0);
      expect(store.selectedIds.size).toBe(0);
    });
  });

  describe('边界情况测试', () => {
    it('空列表时应该正确处理全选状态', async () => {
      const store = useInventoryStore();
      
      expect(store.isCurrentPageAllSelected).toBe(false);
      expect(store.isCurrentPageIndeterminate).toBe(false);
      expect(store.currentPageSelectedCount).toBe(0);
    });

    it('应该处理无效的页码切换', async () => {
      const store = useInventoryStore();
      
      await store.fetchList();
      const originalPage = store.currentPage;
      
      await store.changePage(0);
      expect(store.currentPage).toBe(originalPage);
      
      await store.changePage(-1);
      expect(store.currentPage).toBe(originalPage);
    });

    it('全选后取消单个应该显示部分选中状态', async () => {
      const store = useInventoryStore();
      
      await store.fetchList();
      store.toggleCurrentPageSelection();
      expect(store.isCurrentPageAllSelected).toBe(true);
      expect(store.isCurrentPageIndeterminate).toBe(false);
      
      store.toggleSelection('batch-1');
      expect(store.isCurrentPageAllSelected).toBe(false);
      expect(store.isCurrentPageIndeterminate).toBe(true);
      expect(store.currentPageSelectedCount).toBe(9);
    });

    it('应该正确处理每页数量变化后的分页计算', async () => {
      const store = useInventoryStore();
      
      await store.fetchList();
      expect(store.pageSize).toBe(10);
      
      await store.changePageSize(5);
      expect(store.pageSize).toBe(5);
      expect(store.list.length).toBe(5);
      
      await store.changePage(2);
      expect(store.list[0].id).toBe('batch-6');
      
      await store.changePage(3);
      expect(store.list[0].id).toBe('batch-11');
    });
  });
});
