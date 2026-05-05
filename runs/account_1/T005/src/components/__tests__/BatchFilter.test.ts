import { describe, it, expect, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import BatchFilter from '../BatchFilter.vue';
import type { InventoryBatch, BatchFilter as BatchFilterType } from '@/types';

describe('BatchFilter.vue - Basic Rendering Tests', () => {
  it('should render all filter fields correctly', () => {
    const wrapper = mount(BatchFilter);

    const inputs = wrapper.findAll('input[type="text"]');
    expect(inputs.length).toBe(2);

    const selects = wrapper.findAll('select');
    expect(selects.length).toBe(2);

    const dateInputs = wrapper.findAll('input[type="date"]');
    expect(dateInputs.length).toBe(2);

    const buttons = wrapper.findAll('button');
    expect(buttons.length).toBe(2);
  });

  it('should render with custom warehouses', () => {
    const customWarehouses = ['X仓', 'Y仓', 'Z仓'];
    const wrapper = mount(BatchFilter, {
      props: {
        warehouses: customWarehouses,
      },
    });

    const warehouseSelect = wrapper.findAll('select')[0];
    const options = warehouseSelect.findAll('option');

    expect(options.length).toBe(customWarehouses.length + 1);
    expect(options[1].text()).toBe('X仓');
    expect(options[2].text()).toBe('Y仓');
    expect(options[3].text()).toBe('Z仓');
  });

  it('should render with default warehouses', () => {
    const wrapper = mount(BatchFilter);

    const warehouseSelect = wrapper.findAll('select')[0];
    const options = warehouseSelect.findAll('option');

    expect(options.length).toBe(5);
    expect(options[0].text()).toBe('全部仓库');
    expect(options[1].text()).toBe('A仓');
    expect(options[2].text()).toBe('B仓');
    expect(options[3].text()).toBe('C仓');
    expect(options[4].text()).toBe('D仓');
  });

  it('should render status options correctly', () => {
    const wrapper = mount(BatchFilter);

    const statusSelect = wrapper.findAll('select')[1];
    const options = statusSelect.findAll('option');

    expect(options.length).toBe(4);
    expect(options[0].text()).toBe('全部状态');
    expect(options[1].text()).toBe('正常');
    expect(options[2].text()).toBe('即将过期');
    expect(options[3].text()).toBe('已过期');
  });

  it('should have correct placeholder texts', () => {
    const wrapper = mount(BatchFilter);

    const inputs = wrapper.findAll('input[type="text"]');
    expect(inputs[0].attributes('placeholder')).toBe('请输入批次号');
    expect(inputs[1].attributes('placeholder')).toBe('请输入产品名称');
  });
});

describe('BatchFilter.vue - Filter Emission Tests', () => {
  it('should emit filter event with correct values when search button is clicked', async () => {
    const wrapper = mount(BatchFilter);

    const batchNoInput = wrapper.findAll('input[type="text"]')[0];
    await batchNoInput.setValue('B2024');

    const productNameInput = wrapper.findAll('input[type="text"]')[1];
    await productNameInput.setValue('测试产品');

    const warehouseSelect = wrapper.findAll('select')[0];
    await warehouseSelect.setValue('A仓');

    const statusSelect = wrapper.findAll('select')[1];
    await statusSelect.setValue('normal');

    const dateInputs = wrapper.findAll('input[type="date"]');
    await dateInputs[0].setValue('2024-01-01');
    await dateInputs[1].setValue('2024-12-31');

    const searchButton = wrapper.find('.btn-primary');
    await searchButton.trigger('click');

    const emitted = wrapper.emitted('filter');
    expect(emitted).toBeTruthy();
    expect(emitted?.[0][0]).toEqual({
      batchNo: 'B2024',
      productName: '测试产品',
      warehouse: 'A仓',
      status: 'normal',
      startDate: '2024-01-01',
      endDate: '2024-12-31',
    });
  });

  it('should emit filter event with empty values when no input', async () => {
    const wrapper = mount(BatchFilter);

    const searchButton = wrapper.find('.btn-primary');
    await searchButton.trigger('click');

    const emitted = wrapper.emitted('filter');
    expect(emitted).toBeTruthy();
    expect(emitted?.[0][0]).toEqual({
      batchNo: '',
      productName: '',
      warehouse: '',
      status: '',
      startDate: '',
      endDate: '',
    });
  });

  it('should emit filter event on Enter key in text inputs', async () => {
    const wrapper = mount(BatchFilter);

    const batchNoInput = wrapper.findAll('input[type="text"]')[0];
    await batchNoInput.setValue('TEST123');
    await batchNoInput.trigger('keyup.enter');

    expect(wrapper.emitted('filter')).toBeTruthy();
    expect(wrapper.emitted('filter')?.[0][0].batchNo).toBe('TEST123');
  });

  it('should emit reset event and clear all filters when reset button is clicked', async () => {
    const wrapper = mount(BatchFilter);

    const batchNoInput = wrapper.findAll('input[type="text"]')[0];
    await batchNoInput.setValue('B2024');

    const productNameInput = wrapper.findAll('input[type="text"]')[1];
    await productNameInput.setValue('测试产品');

    const warehouseSelect = wrapper.findAll('select')[0];
    await warehouseSelect.setValue('A仓');

    const statusSelect = wrapper.findAll('select')[1];
    await statusSelect.setValue('normal');

    const dateInputs = wrapper.findAll('input[type="date"]');
    await dateInputs[0].setValue('2024-01-01');
    await dateInputs[1].setValue('2024-12-31');

    const resetButton = wrapper.findAll('button')[1];
    await resetButton.trigger('click');

    expect(wrapper.emitted('reset')).toBeTruthy();

    expect((batchNoInput.element as HTMLInputElement).value).toBe('');
    expect((productNameInput.element as HTMLInputElement).value).toBe('');
    expect((warehouseSelect.element as HTMLSelectElement).value).toBe('');
    expect((statusSelect.element as HTMLSelectElement).value).toBe('');
    expect((dateInputs[0].element as HTMLInputElement).value).toBe('');
    expect((dateInputs[1].element as HTMLInputElement).value).toBe('');
  });
});

describe('BatchFilter.vue - Boundary Tests', () => {
  it('should handle empty warehouses prop', () => {
    const wrapper = mount(BatchFilter, {
      props: {
        warehouses: [],
      },
    });

    const warehouseSelect = wrapper.findAll('select')[0];
    const options = warehouseSelect.findAll('option');

    expect(options.length).toBe(1);
    expect(options[0].text()).toBe('全部仓库');
  });

  it('should handle special characters in text inputs', async () => {
    const wrapper = mount(BatchFilter);

    const batchNoInput = wrapper.findAll('input[type="text"]')[0];
    await batchNoInput.setValue('B-2024@#$%^&*()');

    const productNameInput = wrapper.findAll('input[type="text"]')[1];
    await productNameInput.setValue('测试<product>名称');

    const searchButton = wrapper.find('.btn-primary');
    await searchButton.trigger('click');

    const emitted = wrapper.emitted('filter');
    expect(emitted?.[0][0].batchNo).toBe('B-2024@#$%^&*()');
    expect(emitted?.[0][0].productName).toBe('测试<product>名称');
  });

  it('should handle very long text in inputs', async () => {
    const wrapper = mount(BatchFilter);

    const longText = 'a'.repeat(1000);
    const batchNoInput = wrapper.findAll('input[type="text"]')[0];
    await batchNoInput.setValue(longText);

    const searchButton = wrapper.find('.btn-primary');
    await searchButton.trigger('click');

    const emitted = wrapper.emitted('filter');
    expect(emitted?.[0][0].batchNo).toBe(longText);
  });

  it('should filter correctly with only some fields filled', async () => {
    const wrapper = mount(BatchFilter);

    const statusSelect = wrapper.findAll('select')[1];
    await statusSelect.setValue('warning');

    const searchButton = wrapper.find('.btn-primary');
    await searchButton.trigger('click');

    const emitted = wrapper.emitted('filter');
    expect(emitted?.[0][0]).toEqual({
      batchNo: '',
      productName: '',
      warehouse: '',
      status: 'warning',
      startDate: '',
      endDate: '',
    });
  });
});

describe('BatchFilter.vue - Date Range Tests', () => {
  it('should emit startDate and endDate when selected', async () => {
    const wrapper = mount(BatchFilter);

    const dateInputs = wrapper.findAll('input[type="date"]');
    await dateInputs[0].setValue('2024-01-15');
    await dateInputs[1].setValue('2024-06-30');

    const searchButton = wrapper.find('.btn-primary');
    await searchButton.trigger('click');

    const emitted = wrapper.emitted('filter');
    expect(emitted?.[0][0].startDate).toBe('2024-01-15');
    expect(emitted?.[0][0].endDate).toBe('2024-06-30');
  });

  it('should handle startDate only', async () => {
    const wrapper = mount(BatchFilter);

    const dateInputs = wrapper.findAll('input[type="date"]');
    await dateInputs[0].setValue('2024-01-01');

    const searchButton = wrapper.find('.btn-primary');
    await searchButton.trigger('click');

    const emitted = wrapper.emitted('filter');
    expect(emitted?.[0][0].startDate).toBe('2024-01-01');
    expect(emitted?.[0][0].endDate).toBe('');
  });

  it('should handle endDate only', async () => {
    const wrapper = mount(BatchFilter);

    const dateInputs = wrapper.findAll('input[type="date"]');
    await dateInputs[1].setValue('2024-12-31');

    const searchButton = wrapper.find('.btn-primary');
    await searchButton.trigger('click');

    const emitted = wrapper.emitted('filter');
    expect(emitted?.[0][0].startDate).toBe('');
    expect(emitted?.[0][0].endDate).toBe('2024-12-31');
  });

  it('should clear dates when reset is clicked', async () => {
    const wrapper = mount(BatchFilter);

    const dateInputs = wrapper.findAll('input[type="date"]');
    await dateInputs[0].setValue('2024-01-01');
    await dateInputs[1].setValue('2024-12-31');

    const resetButton = wrapper.findAll('button')[1];
    await resetButton.trigger('click');

    expect((dateInputs[0].element as HTMLInputElement).value).toBe('');
    expect((dateInputs[1].element as HTMLInputElement).value).toBe('');
  });
});

describe('BatchFilter.vue - Status Filter Tests', () => {
  it('should emit correct status values', async () => {
    const wrapper = mount(BatchFilter);
    const statusSelect = wrapper.findAll('select')[1];

    const statusMap: Record<string, InventoryBatch['status'] | ''> = {
      '': '',
      'normal': 'normal',
      'warning': 'warning',
      'expired': 'expired',
    };

    for (const [value, expected] of Object.entries(statusMap)) {
      await statusSelect.setValue(value);
      const searchButton = wrapper.find('.btn-primary');
      await searchButton.trigger('click');

      const emitted = wrapper.emitted('filter');
      const lastEmit = emitted?.[emitted.length - 1][0];
      expect(lastEmit.status).toBe(expected);
    }
  });

  it('should clear status when reset is clicked', async () => {
    const wrapper = mount(BatchFilter);

    const statusSelect = wrapper.findAll('select')[1];
    await statusSelect.setValue('expired');

    const resetButton = wrapper.findAll('button')[1];
    await resetButton.trigger('click');

    expect((statusSelect.element as HTMLSelectElement).value).toBe('');
  });
});

describe('BatchFilter.vue - Warehouse Filter Tests', () => {
  it('should emit correct warehouse values', async () => {
    const customWarehouses = ['东仓', '西仓', '南仓'];
    const wrapper = mount(BatchFilter, {
      props: {
        warehouses: customWarehouses,
      },
    });

    const warehouseSelect = wrapper.findAll('select')[0];

    for (const warehouse of customWarehouses) {
      await warehouseSelect.setValue(warehouse);
      const searchButton = wrapper.find('.btn-primary');
      await searchButton.trigger('click');

      const emitted = wrapper.emitted('filter');
      const lastEmit = emitted?.[emitted.length - 1][0];
      expect(lastEmit.warehouse).toBe(warehouse);
    }
  });

  it('should clear warehouse when reset is clicked', async () => {
    const wrapper = mount(BatchFilter);

    const warehouseSelect = wrapper.findAll('select')[0];
    await warehouseSelect.setValue('B仓');

    const resetButton = wrapper.findAll('button')[1];
    await resetButton.trigger('click');

    expect((warehouseSelect.element as HTMLSelectElement).value).toBe('');
  });
});
