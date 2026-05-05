<script setup lang="ts">
import { ref, computed, watch, type Ref } from 'vue';
import { useInventoryStore } from '@/stores/inventory';
import type { InventoryBatch, TransferDraft, TransferItem } from '@/types';
import { storeToRefs } from 'pinia';

interface Props {
  modelValue: boolean;
  selectedBatches?: InventoryBatch[];
  editDraft?: TransferDraft | null;
}

interface Emits {
  (e: 'update:modelValue', value: boolean): void;
  (e: 'saved'): void;
  (e: 'submitted'): void;
}

const props = withDefaults(defineProps<Props>(), {
  selectedBatches: () => [],
  editDraft: null,
});

const emit = defineEmits<Emits>();

const inventoryStore = useInventoryStore();
const { getSelectedBatches, createDraft, updateDraft, submitDraft } = inventoryStore;

const visible = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val),
});

const warehouses = ['A仓', 'B仓', 'C仓', 'D仓'];

const title = ref('');
const fromWarehouse = ref('');
const toWarehouse = ref('');
const remark = ref('');
const items = ref<(TransferItem & { inputQuantity?: number })[]>([]);
const error = ref<string | null>(null);

watch(
  () => props.editDraft,
  (draft) => {
    if (draft) {
      title.value = draft.title;
      fromWarehouse.value = draft.fromWarehouse;
      toWarehouse.value = draft.toWarehouse;
      remark.value = draft.remark || '';
      items.value = draft.items.map(item => ({
        ...item,
        inputQuantity: item.quantity,
      }));
    }
  },
  { immediate: true }
);

watch(
  () => props.selectedBatches,
  (batches) => {
    if (batches.length > 0 && !props.editDraft) {
      const uniqueWarehouses = [...new Set(batches.map(b => b.warehouse))];
      if (uniqueWarehouses.length === 1) {
        fromWarehouse.value = uniqueWarehouses[0];
      }
      
      items.value = batches.map(batch => ({
        batchId: batch.id,
        batchNo: batch.batchNo,
        productName: batch.productName,
        productCode: batch.productCode,
        quantity: batch.quantity,
        unit: batch.unit,
        fromWarehouse: batch.warehouse,
        toWarehouse: toWarehouse.value,
        inputQuantity: batch.quantity,
      }));
    }
  },
  { immediate: true }
);

const removeItem = (index: number) => {
  items.value.splice(index, 1);
};

const validateForm = (): boolean => {
  error.value = null;
  
  if (!title.value.trim()) {
    error.value = '请输入调拨单标题';
    return false;
  }
  
  if (!fromWarehouse.value) {
    error.value = '请选择调出仓库';
    return false;
  }
  
  if (!toWarehouse.value) {
    error.value = '请选择调入仓库';
    return false;
  }
  
  if (fromWarehouse.value === toWarehouse.value) {
    error.value = '调出仓库和调入仓库不能相同';
    return false;
  }
  
  if (items.value.length === 0) {
    error.value = '请至少选择一个批次进行调拨';
    return false;
  }
  
  for (const item of items.value) {
    if (!item.inputQuantity || item.inputQuantity <= 0) {
      error.value = `批次 ${item.batchNo} 的调拨数量必须大于0`;
      return false;
    }
    if (item.inputQuantity > item.quantity) {
      error.value = `批次 ${item.batchNo} 的调拨数量不能超过库存数量 ${item.quantity}`;
      return false;
    }
  }
  
  return true;
};

const handleSave = async () => {
  if (!validateForm()) return;
  
  try {
    const transferItems: TransferItem[] = items.value.map(item => ({
      batchId: item.batchId,
      batchNo: item.batchNo,
      productName: item.productName,
      productCode: item.productCode,
      quantity: item.inputQuantity!,
      unit: item.unit,
      fromWarehouse: fromWarehouse.value,
      toWarehouse: toWarehouse.value,
    }));
    
    if (props.editDraft) {
      updateDraft(props.editDraft.id, {
        title: title.value,
        items: transferItems,
        fromWarehouse: fromWarehouse.value,
        toWarehouse: toWarehouse.value,
        remark: remark.value || undefined,
      });
    } else {
      createDraft(
        title.value,
        transferItems,
        fromWarehouse.value,
        toWarehouse.value,
        remark.value || undefined
      );
    }
    
    emit('saved');
    closeModal();
  } catch (e) {
    error.value = e instanceof Error ? e.message : '保存失败，请重试';
    console.error('Save draft failed:', e);
  }
};

const handleSubmit = async () => {
  if (!validateForm()) return;
  
  try {
    let draft: TransferDraft | null;
    
    const transferItems: TransferItem[] = items.value.map(item => ({
      batchId: item.batchId,
      batchNo: item.batchNo,
      productName: item.productName,
      productCode: item.productCode,
      quantity: item.inputQuantity!,
      unit: item.unit,
      fromWarehouse: fromWarehouse.value,
      toWarehouse: toWarehouse.value,
    }));
    
    if (props.editDraft) {
      draft = updateDraft(props.editDraft.id, {
        title: title.value,
        items: transferItems,
        fromWarehouse: fromWarehouse.value,
        toWarehouse: toWarehouse.value,
        remark: remark.value || undefined,
        status: 'pending',
      });
    } else {
      draft = createDraft(
        title.value,
        transferItems,
        fromWarehouse.value,
        toWarehouse.value,
        remark.value || undefined
      );
      
      if (draft) {
        submitDraft(draft.id);
      }
    }
    
    emit('submitted');
    closeModal();
  } catch (e) {
    error.value = e instanceof Error ? e.message : '提交失败，请重试';
    console.error('Submit draft failed:', e);
  }
};

const closeModal = () => {
  visible.value = false;
  error.value = null;
};

watch(
  visible,
  (val) => {
    if (!val) {
      error.value = null;
    }
  }
);
</script>

<template>
  <Teleport to="body">
    <Transition name="modal">
      <div v-if="visible" class="modal-overlay" @click.self="closeModal">
        <div class="modal-container">
          <div class="modal-header">
            <h3 class="modal-title">
              {{ editDraft ? '编辑调拨单' : '新建调拨单' }}
            </h3>
            <button class="modal-close" @click="closeModal">&times;</button>
          </div>
          
          <div class="modal-body">
            <div v-if="error" class="error-alert">
              {{ error }}
            </div>
            
            <div class="form-grid">
              <div class="form-item">
                <label class="form-label">
                  调拨单标题 <span class="required">*</span>
                </label>
                <input 
                  v-model="title" 
                  type="text" 
                  class="input"
                  placeholder="请输入调拨单标题"
                />
              </div>
              
              <div class="form-item">
                <label class="form-label">
                  调出仓库 <span class="required">*</span>
                </label>
                <select v-model="fromWarehouse" class="select">
                  <option value="">请选择</option>
                  <option v-for="wh in warehouses" :key="wh" :value="wh">{{ wh }}</option>
                </select>
              </div>
              
              <div class="form-item">
                <label class="form-label">
                  调入仓库 <span class="required">*</span>
                </label>
                <select v-model="toWarehouse" class="select">
                  <option value="">请选择</option>
                  <option v-for="wh in warehouses" :key="wh" :value="wh">{{ wh }}</option>
                </select>
              </div>
              
              <div class="form-item full-width">
                <label class="form-label">备注</label>
                <textarea 
                  v-model="remark" 
                  class="input textarea"
                  placeholder="请输入备注信息"
                  rows="2"
                ></textarea>
              </div>
            </div>
            
            <div class="items-section">
              <div class="section-header">
                <h4 class="section-title">调拨明细</h4>
                <span class="item-count">共 {{ items.length }} 项</span>
              </div>
              
              <div v-if="items.length === 0" class="empty-items">
                暂无调拨明细，请先从列表中选择批次
              </div>
              
              <div v-else class="items-table-container">
                <table class="items-table">
                  <thead>
                    <tr>
                      <th>批次号</th>
                      <th>产品名称</th>
                      <th>库存数量</th>
                      <th>调拨数量</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(item, index) in items" :key="item.batchId">
                      <td>{{ item.batchNo }}</td>
                      <td>{{ item.productName }}</td>
                      <td>{{ item.quantity }} {{ item.unit }}</td>
                      <td class="quantity-cell">
                        <input 
                          v-model.number="item.inputQuantity" 
                          type="number" 
                          class="input quantity-input"
                          :min="1"
                          :max="item.quantity"
                        />
                        <span class="unit-text">{{ item.unit }}</span>
                      </td>
                      <td>
                        <button 
                          class="btn btn-remove"
                          @click="removeItem(index)"
                        >
                          移除
                        </button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          
          <div class="modal-footer">
            <button class="btn" @click="closeModal">取消</button>
            <button class="btn" @click="handleSave">保存草稿</button>
            <button class="btn btn-primary" @click="handleSubmit">提交审批</button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 16px;
}

.modal-container {
  background-color: var(--white);
  border-radius: 8px;
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.2);
  width: 100%;
  max-width: 800px;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 24px;
  border-bottom: 1px solid var(--border-color);
}

.modal-title {
  font-size: 18px;
  font-weight: 600;
  color: var(--text-color);
  margin: 0;
}

.modal-close {
  background: none;
  border: none;
  font-size: 24px;
  color: var(--text-secondary);
  cursor: pointer;
  padding: 0;
  line-height: 1;
}

.modal-close:hover {
  color: var(--text-color);
}

.modal-body {
  padding: 24px;
  overflow-y: auto;
  flex: 1;
}

.error-alert {
  background-color: #fff2f0;
  border: 1px solid #ffccc7;
  border-radius: 4px;
  padding: 12px 16px;
  color: var(--error-color);
  margin-bottom: 16px;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 16px;
  margin-bottom: 24px;
}

.form-item.full-width {
  grid-column: 1 / -1;
}

.form-label {
  display: block;
  font-size: 14px;
  color: var(--text-secondary);
  margin-bottom: 6px;
}

.form-label .required {
  color: var(--error-color);
}

.textarea {
  min-height: 60px;
  resize: vertical;
}

.items-section {
  border-top: 1px solid var(--border-color);
  padding-top: 16px;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.section-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-color);
  margin: 0;
}

.item-count {
  font-size: 14px;
  color: var(--text-secondary);
}

.empty-items {
  text-align: center;
  padding: 32px;
  color: var(--text-secondary);
  background-color: #fafafa;
  border-radius: 4px;
}

.items-table-container {
  overflow-x: auto;
  border: 1px solid var(--border-color);
  border-radius: 4px;
}

.items-table {
  width: 100%;
  border-collapse: collapse;
  min-width: 500px;
}

.items-table th,
.items-table td {
  padding: 12px 16px;
  text-align: left;
  border-bottom: 1px solid var(--border-color);
}

.items-table th {
  background-color: #fafafa;
  font-weight: 600;
  color: var(--text-color);
}

.items-table tr:last-child td {
  border-bottom: none;
}

.quantity-cell {
  display: flex;
  align-items: center;
  gap: 8px;
}

.quantity-input {
  width: 100px;
}

.unit-text {
  color: var(--text-secondary);
  font-size: 14px;
}

.btn-remove {
  color: var(--error-color);
  border-color: var(--error-color);
}

.btn-remove:hover {
  background-color: #fff2f0;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  padding: 16px 24px;
  border-top: 1px solid var(--border-color);
}

.modal-enter-active,
.modal-leave-active {
  transition: opacity 0.3s ease;
}

.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}

@media (max-width: 640px) {
  .modal-overlay {
    padding: 8px;
  }
  
  .modal-body {
    padding: 16px;
  }
  
  .modal-footer {
    flex-direction: column;
  }
  
  .modal-footer .btn {
    width: 100%;
  }
  
  .form-grid {
    grid-template-columns: 1fr;
  }
}
</style>
