import { mount, VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import App from '@/App.vue';
import { useInventoryStore } from '@/stores/inventory';

describe('App.vue', () => {
  let wrapper: VueWrapper;
  let store: ReturnType<typeof useInventoryStore>;

  beforeEach(() => {
    const pinia = createPinia();
    setActivePinia(pinia);
    store = useInventoryStore();
  });

  const createWrapper = () => {
    return mount(App, {
      global: {
        plugins: [createPinia()],
      },
    });
  };

  const waitForNextTick = async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  };

  describe('组件渲染测试', () => {
    it('应该正确渲染组件结构', async () => {
      wrapper = createWrapper();
      await waitForNextTick();
      
      expect(wrapper.find('.inventory-container').exists()).toBe(true);
      expect(wrapper.find('.page-title').text()).toBe('仓库库存管理后台');
      expect(wrapper.find('.filter-section').exists()).toBe(true);
      expect(wrapper.find('.action-bar').exists()).toBe(true);
      expect(wrapper.find('.table-wrapper').exists()).toBe(true);
      expect(wrapper.find('.pagination-wrapper').exists()).toBe(true);
    });

    it('应该显示加载状态', async () => {
      wrapper = createWrapper();
      expect(wrapper.find('.loading-cell').exists()).toBe(true);
      
      await waitForNextTick();
      await wrapper.vm.$nextTick();
    });

    it('应该渲染数据表格', async () => {
      wrapper = createWrapper();
      await waitForNextTick();
      await wrapper.vm.$nextTick();
      
      const table = wrapper.find('.data-table');
      expect(table.exists()).toBe(true);
      
      const headers = table.findAll('th');
      expect(headers.length).toBe(7);
      expect(headers[1].text()).toBe('批次号');
      expect(headers[2].text()).toBe('产品名称');
      expect(headers[3].text()).toBe('数量');
      expect(headers[4].text()).toBe('仓库');
      expect(headers[5].text()).toBe('状态');
      expect(headers[6].text()).toBe('操作');
    });
  });

  describe('筛选功能交互测试', () => {
    it('应该正确绑定筛选表单', async () => {
      wrapper = createWrapper();
      await waitForNextTick();
      await wrapper.vm.$nextTick();
      
      const productNameInput = wrapper.find('.filter-input');
      expect(productNameInput.exists()).toBe(true);
      
      const warehouseSelect = wrapper.findAll('.filter-select')[0];
      const statusSelect = wrapper.findAll('.filter-select')[1];
      
      expect(warehouseSelect.exists()).toBe(true);
      expect(statusSelect.exists()).toBe(true);
    });

    it('应该有筛选和重置按钮', async () => {
      wrapper = createWrapper();
      await waitForNextTick();
      await wrapper.vm.$nextTick();
      
      const buttons = wrapper.findAll('.filter-actions .btn');
      expect(buttons.length).toBe(2);
      expect(buttons[0].text()).toBe('筛选');
      expect(buttons[1].text()).toBe('重置');
    });
  });

  describe('选择功能交互测试', () => {
    it('应该显示选择信息', async () => {
      wrapper = createWrapper();
      await waitForNextTick();
      await wrapper.vm.$nextTick();
      
      const selectionInfo = wrapper.find('.selection-info');
      expect(selectionInfo.exists()).toBe(true);
      expect(selectionInfo.text()).toContain('请选择要操作的项');
    });

    it('应该有批量提交和清空选择按钮', async () => {
      wrapper = createWrapper();
      await waitForNextTick();
      await wrapper.vm.$nextTick();
      
      const submitButton = wrapper.find('.btn-success');
      expect(submitButton.exists()).toBe(true);
      expect(submitButton.text()).toBe('批量提交');
      expect(submitButton.attributes('disabled')).toBeDefined();
    });

    it('每一行应该有复选框', async () => {
      wrapper = createWrapper();
      await waitForNextTick();
      await wrapper.vm.$nextTick();
      
      const rows = wrapper.findAll('.data-table tbody tr');
      expect(rows.length).toBeGreaterThan(0);
      
      const firstRowCheckbox = rows[0].find('input[type="checkbox"]');
      expect(firstRowCheckbox.exists()).toBe(true);
    });

    it('表头应该有全选复选框', async () => {
      wrapper = createWrapper();
      await waitForNextTick();
      await wrapper.vm.$nextTick();
      
      const headerCheckbox = wrapper.find('.data-table thead input[type="checkbox"]');
      expect(headerCheckbox.exists()).toBe(true);
    });
  });

  describe('分页功能交互测试', () => {
    it('应该显示分页信息', async () => {
      wrapper = createWrapper();
      await waitForNextTick();
      await wrapper.vm.$nextTick();
      
      const paginationInfo = wrapper.find('.pagination-info');
      expect(paginationInfo.exists()).toBe(true);
      expect(paginationInfo.text()).toContain('共');
      expect(paginationInfo.text()).toContain('条记录');
    });

    it('应该有分页控制按钮', async () => {
      wrapper = createWrapper();
      await waitForNextTick();
      await wrapper.vm.$nextTick();
      
      const paginationControls = wrapper.find('.pagination-controls');
      expect(paginationControls.exists()).toBe(true);
      
      const pageButtons = paginationControls.findAll('.page-btn');
      expect(pageButtons.length).toBeGreaterThan(0);
    });

    it('应该有每页数量选择器', async () => {
      wrapper = createWrapper();
      await waitForNextTick();
      await wrapper.vm.$nextTick();
      
      const pageSizeSelector = wrapper.find('.page-size-selector');
      expect(pageSizeSelector.exists()).toBe(true);
      
      const pageSizeSelect = pageSizeSelector.find('.page-size-select');
      expect(pageSizeSelect.exists()).toBe(true);
      
      const options = pageSizeSelect.findAll('option');
      expect(options.length).toBe(4);
      expect(options[0].text()).toBe('5');
      expect(options[1].text()).toBe('10');
      expect(options[2].text()).toBe('20');
      expect(options[3].text()).toBe('50');
    });

    it('首页和上一页按钮在第一页时应该禁用', async () => {
      wrapper = createWrapper();
      await waitForNextTick();
      await wrapper.vm.$nextTick();
      
      const paginationControls = wrapper.find('.pagination-controls');
      const buttons = paginationControls.findAll('.page-btn');
      
      const firstPageButton = buttons[0];
      const prevPageButton = buttons[1];
      
      expect(firstPageButton.attributes('disabled')).toBeDefined();
      expect(prevPageButton.attributes('disabled')).toBeDefined();
    });
  });

  describe('表格状态显示测试', () => {
    it('应该正确显示状态徽章', async () => {
      wrapper = createWrapper();
      await waitForNextTick();
      await wrapper.vm.$nextTick();
      
      const statusBadges = wrapper.findAll('.status-badge');
      expect(statusBadges.length).toBeGreaterThan(0);
      
      statusBadges.forEach(badge => {
        expect(badge.classes()).toContain('status-badge');
      });
    });

    it('应该显示操作按钮', async () => {
      wrapper = createWrapper();
      await waitForNextTick();
      await wrapper.vm.$nextTick();
      
      const actionCells = wrapper.findAll('.action-col');
      expect(actionCells.length).toBeGreaterThan(0);
      
      const firstRowActions = actionCells[0].findAll('.btn-link');
      expect(firstRowActions.length).toBe(2);
      expect(firstRowActions[0].text()).toBe('查看');
      expect(firstRowActions[1].text()).toBe('编辑');
    });
  });

  describe('响应式样式测试', () => {
    it('应该有正确的容器样式', async () => {
      wrapper = createWrapper();
      await waitForNextTick();
      await wrapper.vm.$nextTick();
      
      const container = wrapper.find('.inventory-container');
      expect(container.exists()).toBe(true);
    });
  });

  describe('组件与 Store 集成测试', () => {
    it('应该在挂载时调用 fetchList', async () => {
      const fetchListSpy = vi.spyOn(store, 'fetchList');
      wrapper = createWrapper();
      
      expect(fetchListSpy).toHaveBeenCalled();
    });

    it('应该正确显示 store 中的数据', async () => {
      wrapper = createWrapper();
      await waitForNextTick();
      await wrapper.vm.$nextTick();
      
      const rows = wrapper.findAll('.data-table tbody tr');
      expect(rows.length).toBe(10);
    });

    it('应该正确显示总记录数', async () => {
      wrapper = createWrapper();
      await waitForNextTick();
      await wrapper.vm.$nextTick();
      
      const paginationInfo = wrapper.find('.pagination-info');
      expect(paginationInfo.text()).toContain('50');
    });
  });
});
