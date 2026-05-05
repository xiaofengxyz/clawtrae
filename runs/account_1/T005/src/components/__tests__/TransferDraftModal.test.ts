import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { setActivePinia, createPinia } from 'pinia';
import TransferDraftModal from '../TransferDraftModal.vue';
import type { InventoryBatch, TransferDraft } from '@/types';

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

const createMockBatch = (overrides: Partial<InventoryBatch> = {}): InventoryBatch => ({
  id: 'batch-1',
  batchNo: 'B202401010001',
  productName: '测试产品',
  productCode: 'TEST001',
  quantity: 100,
  unit: '个',
  warehouse: 'A仓',
  location: 'A-01',
  productionDate: '2024-01-01',
  expiryDate: '2025-01-01',
  status: 'normal',
  createTime: '2024-01-01',
  updateTime: '2024-01-01',
  ...overrides,
});

const createMockDraft = (overrides: Partial<TransferDraft> = {}): TransferDraft => ({
  id: 'draft-1',
  title: '测试调拨单',
  items: [
    {
      batchId: 'batch-1',
      batchNo: 'B202401010001',
      productName: '测试产品',
      productCode: 'TEST001',
      quantity: 50,
      unit: '个',
      fromWarehouse: 'A仓',
      toWarehouse: 'B仓',
    },
  ],
  fromWarehouse: 'A仓',
  toWarehouse: 'B仓',
  status: 'draft',
  createTime: '2024-01-01T00:00:00.000Z',
  updateTime: '2024-01-01T00:00:00.000Z',
  ...overrides,
});

describe('TransferDraftModal.vue - Basic Rendering Tests', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mockLocalStorage.clear();
    vi.clearAllMocks();
  });

  it('should not render when modelValue is false', () => {
    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: false,
      },
      attachTo: document.body,
    });

    expect(wrapper.find('.modal-overlay').exists()).toBe(false);
    wrapper.unmount();
  });

  it('should render when modelValue is true', async () => {
    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
      },
      attachTo: document.body,
    });

    expect(wrapper.find('.modal-overlay').exists()).toBe(true);
    wrapper.unmount();
  });

  it('should show correct title for new draft', async () => {
    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        editDraft: null,
      },
      attachTo: document.body,
    });

    expect(wrapper.find('.modal-title').text()).toContain('新建调拨单');
    wrapper.unmount();
  });

  it('should show correct title for editing draft', async () => {
    const draft = createMockDraft();
    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        editDraft: draft,
      },
      attachTo: document.body,
    });

    expect(wrapper.find('.modal-title').text()).toContain('编辑调拨单');
    wrapper.unmount();
  });
});

describe('TransferDraftModal.vue - Draft Recovery Tests', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mockLocalStorage.clear();
    vi.clearAllMocks();
  });

  it('should populate form with draft data when editDraft is provided', async () => {
    const draft = createMockDraft({
      title: '编辑测试草稿',
      fromWarehouse: 'C仓',
      toWarehouse: 'D仓',
      remark: '测试备注',
    });

    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        editDraft: draft,
      },
      attachTo: document.body,
    });

    await wrapper.vm.$nextTick();

    const titleInput = wrapper.find('input[placeholder="请输入调拨单标题"]');
    expect((titleInput.element as HTMLInputElement).value).toBe('编辑测试草稿');

    const remarkInput = wrapper.find('textarea[placeholder="请输入备注信息"]');
    expect((remarkInput.element as HTMLTextAreaElement).value).toBe('测试备注');

    const itemsRows = wrapper.findAll('.items-table tbody tr');
    expect(itemsRows.length).toBe(1);
    expect(itemsRows[0].text()).toContain('B202401010001');
    expect(itemsRows[0].text()).toContain('测试产品');

    wrapper.unmount();
  });

  it('should pre-fill fromWarehouse when selectedBatches have single warehouse', async () => {
    const batches = [
      createMockBatch({ warehouse: 'B仓' }),
      createMockBatch({ id: 'batch-2', warehouse: 'B仓' }),
    ];

    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        selectedBatches: batches,
      },
      attachTo: document.body,
    });

    await wrapper.vm.$nextTick();

    const fromSelect = wrapper.findAll('select')[0];
    expect((fromSelect.element as HTMLSelectElement).value).toBe('B仓');

    wrapper.unmount();
  });

  it('should not pre-fill fromWarehouse when selectedBatches have multiple warehouses', async () => {
    const batches = [
      createMockBatch({ warehouse: 'A仓' }),
      createMockBatch({ id: 'batch-2', warehouse: 'B仓' }),
    ];

    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        selectedBatches: batches,
      },
      attachTo: document.body,
    });

    await wrapper.vm.$nextTick();

    const fromSelect = wrapper.findAll('select')[0];
    expect((fromSelect.element as HTMLSelectElement).value).toBe('');

    wrapper.unmount();
  });

  it('should populate items from selectedBatches', async () => {
    const batches = [
      createMockBatch({
        id: 'batch-1',
        batchNo: 'B001',
        productName: '产品1',
        productCode: 'P001',
        quantity: 50,
        unit: '箱',
        warehouse: 'A仓',
      }),
      createMockBatch({
        id: 'batch-2',
        batchNo: 'B002',
        productName: '产品2',
        productCode: 'P002',
        quantity: 100,
        unit: '个',
        warehouse: 'A仓',
      }),
    ];

    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        selectedBatches: batches,
      },
      attachTo: document.body,
    });

    await wrapper.vm.$nextTick();

    const itemsRows = wrapper.findAll('.items-table tbody tr');
    expect(itemsRows.length).toBe(2);
    expect(itemsRows[0].text()).toContain('B001');
    expect(itemsRows[0].text()).toContain('产品1');
    expect(itemsRows[1].text()).toContain('B002');
    expect(itemsRows[1].text()).toContain('产品2');

    const quantityInputs = wrapper.findAll('.quantity-input');
    expect((quantityInputs[0].element as HTMLInputElement).value).toBe('50');
    expect((quantityInputs[1].element as HTMLInputElement).value).toBe('100');

    wrapper.unmount();
  });

  it('should prioritize editDraft over selectedBatches', async () => {
    const draft = createMockDraft({
      title: '草稿优先级测试',
      items: [
        {
          batchId: 'draft-batch-1',
          batchNo: 'DRAFT001',
          productName: '草稿产品',
          productCode: 'DR001',
          quantity: 30,
          unit: '套',
          fromWarehouse: 'A仓',
          toWarehouse: 'B仓',
        },
      ],
    });

    const batches = [
      createMockBatch({
        id: 'selected-batch-1',
        batchNo: 'SELECTED001',
        productName: '选中产品',
      }),
    ];

    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        editDraft: draft,
        selectedBatches: batches,
      },
      attachTo: document.body,
    });

    await wrapper.vm.$nextTick();

    const titleInput = wrapper.find('input[placeholder="请输入调拨单标题"]');
    expect((titleInput.element as HTMLInputElement).value).toBe('草稿优先级测试');

    const itemsRows = wrapper.findAll('.items-table tbody tr');
    expect(itemsRows.length).toBe(1);
    expect(itemsRows[0].text()).toContain('DRAFT001');
    expect(itemsRows[0].text()).toContain('草稿产品');

    wrapper.unmount();
  });
});

describe('TransferDraftModal.vue - Form Validation Tests', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mockLocalStorage.clear();
    vi.clearAllMocks();
  });

  it('should show error when title is empty', async () => {
    const batches = [createMockBatch()];
    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        selectedBatches: batches,
      },
      attachTo: document.body,
    });

    await wrapper.vm.$nextTick();

    const titleInput = wrapper.find('input[placeholder="请输入调拨单标题"]');
    await titleInput.setValue('');

    const fromSelect = wrapper.findAll('select')[0];
    await fromSelect.setValue('A仓');

    const toSelect = wrapper.findAll('select')[1];
    await toSelect.setValue('B仓');

    const saveButton = wrapper.findAll('.btn')[1];
    await saveButton.trigger('click');

    await wrapper.vm.$nextTick();

    expect(wrapper.find('.error-alert').exists()).toBe(true);
    expect(wrapper.find('.error-alert').text()).toContain('请输入调拨单标题');

    wrapper.unmount();
  });

  it('should show error when fromWarehouse is not selected', async () => {
    const batches = [createMockBatch()];
    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        selectedBatches: batches,
      },
      attachTo: document.body,
    });

    await wrapper.vm.$nextTick();

    const titleInput = wrapper.find('input[placeholder="请输入调拨单标题"]');
    await titleInput.setValue('测试调拨单');

    const fromSelect = wrapper.findAll('select')[0];
    await fromSelect.setValue('');

    const toSelect = wrapper.findAll('select')[1];
    await toSelect.setValue('B仓');

    const saveButton = wrapper.findAll('.btn')[1];
    await saveButton.trigger('click');

    await wrapper.vm.$nextTick();

    expect(wrapper.find('.error-alert').exists()).toBe(true);
    expect(wrapper.find('.error-alert').text()).toContain('请选择调出仓库');

    wrapper.unmount();
  });

  it('should show error when toWarehouse is not selected', async () => {
    const batches = [createMockBatch()];
    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        selectedBatches: batches,
      },
      attachTo: document.body,
    });

    await wrapper.vm.$nextTick();

    const titleInput = wrapper.find('input[placeholder="请输入调拨单标题"]');
    await titleInput.setValue('测试调拨单');

    const fromSelect = wrapper.findAll('select')[0];
    await fromSelect.setValue('A仓');

    const toSelect = wrapper.findAll('select')[1];
    await toSelect.setValue('');

    const saveButton = wrapper.findAll('.btn')[1];
    await saveButton.trigger('click');

    await wrapper.vm.$nextTick();

    expect(wrapper.find('.error-alert').exists()).toBe(true);
    expect(wrapper.find('.error-alert').text()).toContain('请选择调入仓库');

    wrapper.unmount();
  });

  it('should show error when fromWarehouse equals toWarehouse', async () => {
    const batches = [createMockBatch()];
    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        selectedBatches: batches,
      },
      attachTo: document.body,
    });

    await wrapper.vm.$nextTick();

    const titleInput = wrapper.find('input[placeholder="请输入调拨单标题"]');
    await titleInput.setValue('测试调拨单');

    const fromSelect = wrapper.findAll('select')[0];
    await fromSelect.setValue('A仓');

    const toSelect = wrapper.findAll('select')[1];
    await toSelect.setValue('A仓');

    const saveButton = wrapper.findAll('.btn')[1];
    await saveButton.trigger('click');

    await wrapper.vm.$nextTick();

    expect(wrapper.find('.error-alert').exists()).toBe(true);
    expect(wrapper.find('.error-alert').text()).toContain('调出仓库和调入仓库不能相同');

    wrapper.unmount();
  });

  it('should show error when no items selected', async () => {
    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        selectedBatches: [],
      },
      attachTo: document.body,
    });

    await wrapper.vm.$nextTick();

    const titleInput = wrapper.find('input[placeholder="请输入调拨单标题"]');
    await titleInput.setValue('测试调拨单');

    const fromSelect = wrapper.findAll('select')[0];
    await fromSelect.setValue('A仓');

    const toSelect = wrapper.findAll('select')[1];
    await toSelect.setValue('B仓');

    const saveButton = wrapper.findAll('.btn')[1];
    await saveButton.trigger('click');

    await wrapper.vm.$nextTick();

    expect(wrapper.find('.error-alert').exists()).toBe(true);
    expect(wrapper.find('.error-alert').text()).toContain('请至少选择一个批次进行调拨');

    wrapper.unmount();
  });

  it('should show error when quantity is zero or negative', async () => {
    const batches = [createMockBatch()];
    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        selectedBatches: batches,
      },
      attachTo: document.body,
    });

    await wrapper.vm.$nextTick();

    const titleInput = wrapper.find('input[placeholder="请输入调拨单标题"]');
    await titleInput.setValue('测试调拨单');

    const fromSelect = wrapper.findAll('select')[0];
    await fromSelect.setValue('A仓');

    const toSelect = wrapper.findAll('select')[1];
    await toSelect.setValue('B仓');

    const quantityInput = wrapper.find('.quantity-input');
    await quantityInput.setValue('0');

    const saveButton = wrapper.findAll('.btn')[1];
    await saveButton.trigger('click');

    await wrapper.vm.$nextTick();

    expect(wrapper.find('.error-alert').exists()).toBe(true);
    expect(wrapper.find('.error-alert').text()).toContain('调拨数量必须大于0');

    wrapper.unmount();
  });

  it('should show error when quantity exceeds stock', async () => {
    const batches = [createMockBatch({ quantity: 50 })];
    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        selectedBatches: batches,
      },
      attachTo: document.body,
    });

    await wrapper.vm.$nextTick();

    const titleInput = wrapper.find('input[placeholder="请输入调拨单标题"]');
    await titleInput.setValue('测试调拨单');

    const fromSelect = wrapper.findAll('select')[0];
    await fromSelect.setValue('A仓');

    const toSelect = wrapper.findAll('select')[1];
    await toSelect.setValue('B仓');

    const quantityInput = wrapper.find('.quantity-input');
    await quantityInput.setValue('100');

    const saveButton = wrapper.findAll('.btn')[1];
    await saveButton.trigger('click');

    await wrapper.vm.$nextTick();

    expect(wrapper.find('.error-alert').exists()).toBe(true);
    expect(wrapper.find('.error-alert').text()).toContain('不能超过库存数量 50');

    wrapper.unmount();
  });
});

describe('TransferDraftModal.vue - Save and Submit Tests', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mockLocalStorage.clear();
    vi.clearAllMocks();
  });

  it('should emit saved event when save is successful', async () => {
    const batches = [createMockBatch()];
    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        selectedBatches: batches,
      },
      attachTo: document.body,
    });

    await wrapper.vm.$nextTick();

    const titleInput = wrapper.find('input[placeholder="请输入调拨单标题"]');
    await titleInput.setValue('测试保存调拨单');

    const fromSelect = wrapper.findAll('select')[0];
    await fromSelect.setValue('A仓');

    const toSelect = wrapper.findAll('select')[1];
    await toSelect.setValue('B仓');

    const saveButton = wrapper.findAll('.btn')[1];
    await saveButton.trigger('click');

    await wrapper.vm.$nextTick();

    expect(wrapper.emitted('saved')).toBeTruthy();
    expect(wrapper.emitted('update:modelValue')).toBeTruthy();

    wrapper.unmount();
  });

  it('should emit submitted event when submit is successful', async () => {
    const batches = [createMockBatch()];
    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        selectedBatches: batches,
      },
      attachTo: document.body,
    });

    await wrapper.vm.$nextTick();

    const titleInput = wrapper.find('input[placeholder="请输入调拨单标题"]');
    await titleInput.setValue('测试提交调拨单');

    const fromSelect = wrapper.findAll('select')[0];
    await fromSelect.setValue('A仓');

    const toSelect = wrapper.findAll('select')[1];
    await toSelect.setValue('B仓');

    const submitButton = wrapper.find('.btn-primary');
    await submitButton.trigger('click');

    await wrapper.vm.$nextTick();

    expect(wrapper.emitted('submitted')).toBeTruthy();
    expect(wrapper.emitted('update:modelValue')).toBeTruthy();

    wrapper.unmount();
  });

  it('should save draft to localStorage', async () => {
    const batches = [createMockBatch()];
    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        selectedBatches: batches,
      },
      attachTo: document.body,
    });

    await wrapper.vm.$nextTick();

    const titleInput = wrapper.find('input[placeholder="请输入调拨单标题"]');
    await titleInput.setValue('测试保存到本地存储');

    const fromSelect = wrapper.findAll('select')[0];
    await fromSelect.setValue('A仓');

    const toSelect = wrapper.findAll('select')[1];
    await toSelect.setValue('B仓');

    const saveButton = wrapper.findAll('.btn')[1];
    await saveButton.trigger('click');

    await wrapper.vm.$nextTick();

    expect(mockLocalStorage.setItem).toHaveBeenCalled();

    wrapper.unmount();
  });

  it('should close modal on cancel button click', async () => {
    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
      },
      attachTo: document.body,
    });

    const cancelButton = wrapper.findAll('.btn')[0];
    await cancelButton.trigger('click');

    expect(wrapper.emitted('update:modelValue')).toBeTruthy();
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([false]);

    wrapper.unmount();
  });

  it('should close modal on close button click', async () => {
    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
      },
      attachTo: document.body,
    });

    const closeButton = wrapper.find('.modal-close');
    await closeButton.trigger('click');

    expect(wrapper.emitted('update:modelValue')).toBeTruthy();
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([false]);

    wrapper.unmount();
  });
});

describe('TransferDraftModal.vue - Item Management Tests', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mockLocalStorage.clear();
    vi.clearAllMocks();
  });

  it('should show empty items message when no items', async () => {
    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        selectedBatches: [],
      },
      attachTo: document.body,
    });

    await wrapper.vm.$nextTick();

    expect(wrapper.find('.empty-items').exists()).toBe(true);
    expect(wrapper.find('.empty-items').text()).toContain('暂无调拨明细');

    wrapper.unmount();
  });

  it('should show item count', async () => {
    const batches = [
      createMockBatch(),
      createMockBatch({ id: 'batch-2' }),
      createMockBatch({ id: 'batch-3' }),
    ];

    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        selectedBatches: batches,
      },
      attachTo: document.body,
    });

    await wrapper.vm.$nextTick();

    expect(wrapper.find('.item-count').text()).toContain('3');

    wrapper.unmount();
  });

  it('should remove item when remove button clicked', async () => {
    const batches = [
      createMockBatch({ id: 'batch-1', batchNo: 'B001' }),
      createMockBatch({ id: 'batch-2', batchNo: 'B002' }),
    ];

    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        selectedBatches: batches,
      },
      attachTo: document.body,
    });

    await wrapper.vm.$nextTick();

    let itemsRows = wrapper.findAll('.items-table tbody tr');
    expect(itemsRows.length).toBe(2);

    const removeButton = itemsRows[0].find('.btn-remove');
    await removeButton.trigger('click');

    await wrapper.vm.$nextTick();

    itemsRows = wrapper.findAll('.items-table tbody tr');
    expect(itemsRows.length).toBe(1);
    expect(itemsRows[0].text()).toContain('B002');

    wrapper.unmount();
  });

  it('should show empty message after removing all items', async () => {
    const batches = [createMockBatch()];

    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        selectedBatches: batches,
      },
      attachTo: document.body,
    });

    await wrapper.vm.$nextTick();

    let itemsRows = wrapper.findAll('.items-table tbody tr');
    expect(itemsRows.length).toBe(1);

    const removeButton = itemsRows[0].find('.btn-remove');
    await removeButton.trigger('click');

    await wrapper.vm.$nextTick();

    expect(wrapper.find('.empty-items').exists()).toBe(true);

    wrapper.unmount();
  });
});

describe('TransferDraftModal.vue - Edit Draft Tests', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mockLocalStorage.clear();
    vi.clearAllMocks();
  });

  it('should update existing draft when saving edited draft', async () => {
    const draft = createMockDraft({
      title: '原始草稿标题',
      fromWarehouse: 'A仓',
      toWarehouse: 'B仓',
    });

    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        editDraft: draft,
      },
      attachTo: document.body,
    });

    await wrapper.vm.$nextTick();

    const titleInput = wrapper.find('input[placeholder="请输入调拨单标题"]');
    await titleInput.setValue('修改后的草稿标题');

    const toSelect = wrapper.findAll('select')[1];
    await toSelect.setValue('C仓');

    const saveButton = wrapper.findAll('.btn')[1];
    await saveButton.trigger('click');

    await wrapper.vm.$nextTick();

    expect(wrapper.emitted('saved')).toBeTruthy();
    expect(mockLocalStorage.setItem).toHaveBeenCalled();

    wrapper.unmount();
  });

  it('should submit edited draft directly when clicking submit', async () => {
    const draft = createMockDraft({
      title: '待提交的草稿',
      status: 'draft',
    });

    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        editDraft: draft,
      },
      attachTo: document.body,
    });

    await wrapper.vm.$nextTick();

    const submitButton = wrapper.find('.btn-primary');
    await submitButton.trigger('click');

    await wrapper.vm.$nextTick();

    expect(wrapper.emitted('submitted')).toBeTruthy();

    wrapper.unmount();
  });
});

describe('TransferDraftModal.vue - Boundary Tests', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mockLocalStorage.clear();
    vi.clearAllMocks();
  });

  it('should handle whitespace-only title', async () => {
    const batches = [createMockBatch()];
    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
        selectedBatches: batches,
      },
      attachTo: document.body,
    });

    await wrapper.vm.$nextTick();

    const titleInput = wrapper.find('input[placeholder="请输入调拨单标题"]');
    await titleInput.setValue('   ');

    const fromSelect = wrapper.findAll('select')[0];
    await fromSelect.setValue('A仓');

    const toSelect = wrapper.findAll('select')[1];
    await toSelect.setValue('B仓');

    const saveButton = wrapper.findAll('.btn')[1];
    await saveButton.trigger('click');

    await wrapper.vm.$nextTick();

    expect(wrapper.find('.error-alert').exists()).toBe(true);
    expect(wrapper.find('.error-alert').text()).toContain('请输入调拨单标题');

    wrapper.unmount();
  });

  it('should clear error when modal closes', async () => {
    const wrapper = mount(TransferDraftModal, {
      props: {
        modelValue: true,
      },
      attachTo: document.body,
    });

    const saveButton = wrapper.findAll('.btn')[1];
    await saveButton.trigger('click');

    await wrapper.vm.$nextTick();
    expect(wrapper.find('.error-alert').exists()).toBe(true);

    await wrapper.setProps({ modelValue: false });
    await wrapper.setProps({ modelValue: true });

    await wrapper.vm.$nextTick();
    expect(wrapper.find('.error-alert').exists()).toBe(false);

    wrapper.unmount();
  });
});
