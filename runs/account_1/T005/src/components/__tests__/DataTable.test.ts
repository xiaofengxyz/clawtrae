import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import DataTable from '../DataTable.vue';
import type { TableColumn, Pagination } from '@/types';

interface TestData {
  id: string;
  name: string;
  age: number;
  status: string;
}

const createMockData = (count: number): TestData[] => {
  return Array.from({ length: count }, (_, i) => ({
    id: `item-${i + 1}`,
    name: `Name ${i + 1}`,
    age: 20 + i,
    status: i % 2 === 0 ? 'active' : 'inactive',
  }));
};

const mockColumns: TableColumn<TestData>[] = [
  { key: 'name', title: '名称', width: 150 },
  { key: 'age', title: '年龄', width: 100, align: 'center' },
  { key: 'status', title: '状态', width: 120 },
];

const createPagination = (overrides: Partial<Pagination> = {}): Pagination => ({
  current: 1,
  pageSize: 10,
  total: 50,
  ...overrides,
});

describe('DataTable.vue - Table State Tests', () => {
  it('should render table with data correctly', () => {
    const data = createMockData(5);
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data,
      },
    });

    const rows = wrapper.findAll('tbody tr');
    expect(rows.length).toBe(5);

    data.forEach((item, index) => {
      const cells = rows[index].findAll('td');
      expect(cells[0].text()).toBe(item.name);
      expect(cells[1].text()).toBe(item.age.toString());
      expect(cells[2].text()).toBe(item.status);
    });
  });

  it('should show empty state when data is empty', () => {
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data: [],
      },
    });

    expect(wrapper.find('.table-empty-cell').exists()).toBe(true);
    expect(wrapper.find('.table-empty-cell').text()).toContain('暂无数据');
  });

  it('should show loading state when loading prop is true', async () => {
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data: createMockData(5),
        loading: false,
      },
    });

    expect(wrapper.find('.table-loading').exists()).toBe(false);

    await wrapper.setProps({ loading: true });
    expect(wrapper.find('.table-loading').exists()).toBe(true);
    expect(wrapper.find('.table-loading').text()).toContain('加载中');
  });

  it('should render column headers correctly', () => {
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data: createMockData(1),
      },
    });

    const headers = wrapper.findAll('thead th');
    expect(headers.length).toBe(3);
    expect(headers[0].text()).toBe('名称');
    expect(headers[1].text()).toBe('年龄');
    expect(headers[2].text()).toBe('状态');
  });

  it('should apply align class to cells', () => {
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data: createMockData(1),
      },
    });

    const cells = wrapper.findAll('tbody td');
    expect(cells[1].classes()).toContain('align-center');
  });
});

describe('DataTable.vue - Pagination Tests', () => {
  it('should render pagination when pagination prop is provided', () => {
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data: createMockData(10),
        pagination: createPagination(),
      },
    });

    expect(wrapper.find('.pagination-wrapper').exists()).toBe(true);
  });

  it('should not render pagination when pagination prop is not provided', () => {
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data: createMockData(10),
      },
    });

    expect(wrapper.find('.pagination-wrapper').exists()).toBe(false);
  });

  it('should show total records correctly', () => {
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data: createMockData(10),
        pagination: createPagination({ total: 156 }),
      },
    });

    expect(wrapper.find('.pagination-info').text()).toContain('156');
  });

  it('should emit page-change when page is changed', async () => {
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data: createMockData(30),
        pagination: createPagination({ current: 2, pageSize: 10, total: 30 }),
      },
    });

    await wrapper.find('.pagination-btn').trigger('click');
    expect(wrapper.emitted('page-change')).toBeTruthy();
    expect(wrapper.emitted('page-change')?.[0]).toEqual([1]);
  });

  it('should emit page-size-change when page size is changed', async () => {
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data: createMockData(30),
        pagination: createPagination({ total: 30 }),
      },
    });

    const select = wrapper.find('.page-size-select');
    await select.setValue('20');

    expect(wrapper.emitted('page-size-change')).toBeTruthy();
    expect(wrapper.emitted('page-size-change')?.[0]).toEqual([20]);
  });

  it('should disable previous button on first page', () => {
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data: createMockData(30),
        pagination: createPagination({ current: 1, total: 30 }),
      },
    });

    const prevButton = wrapper.findAll('.pagination-btn')[0];
    expect(prevButton.attributes('disabled')).toBeDefined();
  });

  it('should disable next button on last page', () => {
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data: createMockData(30),
        pagination: createPagination({ current: 3, pageSize: 10, total: 30 }),
      },
    });

    const nextButton = wrapper.findAll('.pagination-btn')[1];
    expect(nextButton.attributes('disabled')).toBeDefined();
  });

  it('should render page numbers correctly', () => {
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data: createMockData(50),
        pagination: createPagination({ current: 3, pageSize: 10, total: 50 }),
      },
    });

    const pageButtons = wrapper.findAll('.page-number-btn');
    expect(pageButtons.length).toBeGreaterThan(0);
    expect(pageButtons[2].text()).toBe('3');
    expect(pageButtons[2].classes()).toContain('is-active');
  });

  it('should emit page-change when clicking page number', async () => {
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data: createMockData(50),
        pagination: createPagination({ current: 1, pageSize: 10, total: 50 }),
      },
    });

    const pageButtons = wrapper.findAll('.page-number-btn');
    await pageButtons[2].trigger('click');

    expect(wrapper.emitted('page-change')).toBeTruthy();
    expect(wrapper.emitted('page-change')?.[0]).toEqual([3]);
  });
});

describe('DataTable.vue - Selection Tests', () => {
  it('should render checkboxes when selectable is true', () => {
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data: createMockData(5),
        selectable: true,
      },
    });

    expect(wrapper.find('thead input[type="checkbox"]').exists()).toBe(true);
    expect(wrapper.findAll('tbody input[type="checkbox"]').length).toBe(5);
  });

  it('should not render checkboxes when selectable is false', () => {
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data: createMockData(5),
        selectable: false,
      },
    });

    expect(wrapper.find('thead input[type="checkbox"]').exists()).toBe(false);
  });

  it('should emit update:selectedKeys when row is selected', async () => {
    const data = createMockData(3);
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data,
        selectable: true,
      },
    });

    const checkboxes = wrapper.findAll('tbody input[type="checkbox"]');
    await checkboxes[0].setChecked(true);

    expect(wrapper.emitted('update:selectedKeys')).toBeTruthy();
    expect(wrapper.emitted('update:selectedKeys')?.[0]).toEqual(['item-1']);
  });

  it('should emit selection-change when selection changes', async () => {
    const data = createMockData(3);
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data,
        selectable: true,
      },
    });

    const checkboxes = wrapper.findAll('tbody input[type="checkbox"]');
    await checkboxes[0].setChecked(true);

    expect(wrapper.emitted('selection-change')).toBeTruthy();
    expect(wrapper.emitted('selection-change')?.[0][0].length).toBe(1);
    expect(wrapper.emitted('selection-change')?.[0][0][0].id).toBe('item-1');
  });

  it('should toggle selection when clicking checkbox', async () => {
    const data = createMockData(3);
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data,
        selectable: true,
      },
    });

    const checkboxes = wrapper.findAll('tbody input[type="checkbox"]');
    await checkboxes[0].setChecked(true);
    await checkboxes[0].setChecked(false);

    const events = wrapper.emitted('update:selectedKeys');
    expect(events).toBeTruthy();
    expect(events?.[0]).toEqual(['item-1']);
    expect(events?.[1]).toEqual([]);
  });

  it('should select all when clicking header checkbox', async () => {
    const data = createMockData(3);
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data,
        selectable: true,
      },
    });

    const headerCheckbox = wrapper.find('thead input[type="checkbox"]');
    await headerCheckbox.setChecked(true);

    const events = wrapper.emitted('update:selectedKeys');
    expect(events).toBeTruthy();
    expect(events?.[0]).toEqual(['item-1', 'item-2', 'item-3']);
  });

  it('should deselect all when clicking header checkbox again', async () => {
    const data = createMockData(3);
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data,
        selectable: true,
        selectedKeys: ['item-1', 'item-2', 'item-3'],
      },
    });

    const headerCheckbox = wrapper.find('thead input[type="checkbox"]');
    await headerCheckbox.setChecked(false);

    const events = wrapper.emitted('update:selectedKeys');
    expect(events).toBeTruthy();
    expect(events?.[0]).toEqual([]);
  });

  it('should show indeterminate state when partially selected', async () => {
    const data = createMockData(3);
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data,
        selectable: true,
        selectedKeys: ['item-1'],
      },
    });

    const headerCheckbox = wrapper.find('thead input[type="checkbox"]');
    expect(headerCheckbox.element.indeterminate).toBe(true);
  });

  it('should not show indeterminate when all selected', () => {
    const data = createMockData(3);
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data,
        selectable: true,
        selectedKeys: ['item-1', 'item-2', 'item-3'],
      },
    });

    const headerCheckbox = wrapper.find('thead input[type="checkbox"]');
    expect(headerCheckbox.element.indeterminate).toBe(false);
    expect((headerCheckbox.element as HTMLInputElement).checked).toBe(true);
  });

  it('should not show indeterminate when none selected', () => {
    const data = createMockData(3);
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data,
        selectable: true,
        selectedKeys: [],
      },
    });

    const headerCheckbox = wrapper.find('thead input[type="checkbox"]');
    expect(headerCheckbox.element.indeterminate).toBe(false);
    expect((headerCheckbox.element as HTMLInputElement).checked).toBe(false);
  });
});

describe('DataTable.vue - Cross-Page Selection Tests', () => {
  it('should maintain selectedKeys when page changes (parent-controlled selection)', async () => {
    const page1Data = createMockData(3).map((item, i) => ({ ...item, id: `page1-${i + 1}` }));
    const page2Data = createMockData(3).map((item, i) => ({ ...item, id: `page2-${i + 1}` }));

    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data: page1Data,
        selectable: true,
        selectedKeys: ['page1-1', 'page1-2'],
        pagination: createPagination({ current: 1, pageSize: 3, total: 6 }),
      },
    });

    const checkboxes = wrapper.findAll('tbody input[type="checkbox"]');
    expect((checkboxes[0].element as HTMLInputElement).checked).toBe(true);
    expect((checkboxes[1].element as HTMLInputElement).checked).toBe(true);
    expect((checkboxes[2].element as HTMLInputElement).checked).toBe(false);

    await wrapper.setProps({
      data: page2Data,
      pagination: createPagination({ current: 2, pageSize: 3, total: 6 }),
    });

    const page2Checkboxes = wrapper.findAll('tbody input[type="checkbox"]');
    expect((page2Checkboxes[0].element as HTMLInputElement).checked).toBe(false);
    expect((page2Checkboxes[1].element as HTMLInputElement).checked).toBe(false);
    expect((page2Checkboxes[2].element as HTMLInputElement).checked).toBe(false);

    await wrapper.setProps({
      selectedKeys: ['page1-1', 'page1-2', 'page2-1'],
    });

    const updatedPage2Checkboxes = wrapper.findAll('tbody input[type="checkbox"]');
    expect((updatedPage2Checkboxes[0].element as HTMLInputElement).checked).toBe(true);
  });

  it('should emit update:selectedKeys with accumulated selections when toggling on different pages', async () => {
    const page1Data = createMockData(3).map((item, i) => ({ ...item, id: `page1-${i + 1}` }));
    const page2Data = createMockData(3).map((item, i) => ({ ...item, id: `page2-${i + 1}` }));

    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data: page1Data,
        selectable: true,
        selectedKeys: [],
        pagination: createPagination({ current: 1, pageSize: 3, total: 6 }),
      },
    });

    const page1Checkboxes = wrapper.findAll('tbody input[type="checkbox"]');
    await page1Checkboxes[0].setChecked(true);

    expect(wrapper.emitted('update:selectedKeys')?.[0]).toEqual(['page1-1']);

    await wrapper.setProps({
      data: page2Data,
      selectedKeys: ['page1-1'],
      pagination: createPagination({ current: 2, pageSize: 3, total: 6 }),
    });

    const page2Checkboxes = wrapper.findAll('tbody input[type="checkbox"]');
    await page2Checkboxes[1].setChecked(true);

    expect(wrapper.emitted('update:selectedKeys')?.[1]).toEqual(['page1-1', 'page2-2']);
  });

  it('should handle select-all on current page without affecting other pages', async () => {
    const page1Data = createMockData(3).map((item, i) => ({ ...item, id: `page1-${i + 1}` }));
    const page2Data = createMockData(3).map((item, i) => ({ ...item, id: `page2-${i + 1}` }));

    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data: page1Data,
        selectable: true,
        selectedKeys: [],
        pagination: createPagination({ current: 1, pageSize: 3, total: 6 }),
      },
    });

    const headerCheckbox = wrapper.find('thead input[type="checkbox"]');
    await headerCheckbox.setChecked(true);

    expect(wrapper.emitted('update:selectedKeys')?.[0]).toEqual(['page1-1', 'page1-2', 'page1-3']);

    await wrapper.setProps({
      data: page2Data,
      selectedKeys: ['page1-1', 'page1-2', 'page1-3'],
      pagination: createPagination({ current: 2, pageSize: 3, total: 6 }),
    });

    const page2Checkboxes = wrapper.findAll('tbody input[type="checkbox"]');
    expect((page2Checkboxes[0].element as HTMLInputElement).checked).toBe(false);

    await page2Checkboxes[0].setChecked(true);

    expect(wrapper.emitted('update:selectedKeys')?.[1]).toEqual(['page1-1', 'page1-2', 'page1-3', 'page2-1']);
  });
});

describe('DataTable.vue - Fixed Columns Tests', () => {
  it('should apply left fixed style to columns', () => {
    const columns: TableColumn<TestData>[] = [
      { key: 'name', title: '名称', width: 150, fixed: 'left' },
      { key: 'age', title: '年龄', width: 100 },
      { key: 'status', title: '状态', width: 120 },
    ];

    const wrapper = mount(DataTable, {
      props: {
        columns,
        data: createMockData(1),
      },
    });

    const headerCells = wrapper.findAll('thead th');
    expect(headerCells[0].attributes('style')).toContain('sticky');
    expect(headerCells[0].attributes('style')).toContain('left');
  });

  it('should apply right fixed style to columns', () => {
    const columns: TableColumn<TestData>[] = [
      { key: 'name', title: '名称', width: 150 },
      { key: 'age', title: '年龄', width: 100 },
      { key: 'status', title: '状态', width: 120, fixed: 'right' },
    ];

    const wrapper = mount(DataTable, {
      props: {
        columns,
        data: createMockData(1),
      },
    });

    const headerCells = wrapper.findAll('thead th');
    expect(headerCells[2].attributes('style')).toContain('sticky');
    expect(headerCells[2].attributes('style')).toContain('right');
  });

  it('should apply fixed style to checkbox column when selectable and first column fixed', () => {
    const columns: TableColumn<TestData>[] = [
      { key: 'name', title: '名称', width: 150, fixed: 'left' },
      { key: 'age', title: '年龄', width: 100 },
    ];

    const wrapper = mount(DataTable, {
      props: {
        columns,
        data: createMockData(1),
        selectable: true,
      },
    });

    const checkboxCell = wrapper.find('thead .table-checkbox-cell');
    expect(checkboxCell.attributes('style')).toContain('sticky');
  });
});

describe('DataTable.vue - Boundary Tests', () => {
  it('should handle zero total pages gracefully', () => {
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data: [],
        pagination: createPagination({ total: 0 }),
      },
    });

    expect(wrapper.find('.pagination-wrapper').exists()).toBe(true);
    expect(wrapper.find('.table-empty-cell').exists()).toBe(true);
  });

  it('should not crash when pageSize is zero', () => {
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data: createMockData(5),
        pagination: createPagination({ pageSize: 0, total: 5 }),
      },
    });

    expect(wrapper.find('.pagination-wrapper').exists()).toBe(true);
  });

  it('should handle rowKey as function', () => {
    const data = createMockData(3);
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data,
        selectable: true,
        rowKey: (row: TestData) => `${row.name}-${row.id}`,
      },
    });

    expect(wrapper.find('.table-checkbox-cell').exists()).toBe(true);
  });

  it('should use default rowKey when not provided', () => {
    const data = createMockData(3);
    const wrapper = mount(DataTable, {
      props: {
        columns: mockColumns,
        data,
        selectable: true,
      },
    });

    const checkboxes = wrapper.findAll('tbody input[type="checkbox"]');
    expect(checkboxes.length).toBe(3);
  });

  it('should render column with render function', () => {
    const columns: TableColumn<TestData>[] = [
      { key: 'name', title: '名称', width: 150 },
      {
        key: 'status',
        title: '状态',
        width: 120,
        render: (row: TestData) => {
          return row.status === 'active' ? '活跃' : '非活跃';
        },
      },
    ];

    const data = [
      { id: '1', name: 'Test', age: 25, status: 'active' },
      { id: '2', name: 'Test2', age: 30, status: 'inactive' },
    ];

    const wrapper = mount(DataTable, {
      props: {
        columns,
        data,
      },
    });

    const cells = wrapper.findAll('tbody td');
    expect(cells[1].text()).toBe('活跃');
    expect(cells[3].text()).toBe('非活跃');
  });
});
