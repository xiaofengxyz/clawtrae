<script setup lang="ts">
import { reactive } from 'vue';
import type { BatchFilter, InventoryBatch } from '@/types';

interface Props {
  warehouses?: string[];
}

interface Emits {
  (e: 'filter', filters: BatchFilter): void;
  (e: 'reset'): void;
}

const props = withDefaults(defineProps<Props>(), {
  warehouses: () => ['A仓', 'B仓', 'C仓', 'D仓'],
});

const emit = defineEmits<Emits>();

const filters = reactive<BatchFilter>({
  batchNo: '',
  productName: '',
  warehouse: '',
  status: '',
  startDate: '',
  endDate: '',
});

const statusOptions: { value: InventoryBatch['status'] | ''; label: string }[] = [
  { value: '', label: '全部状态' },
  { value: 'normal', label: '正常' },
  { value: 'warning', label: '即将过期' },
  { value: 'expired', label: '已过期' },
];

const handleSearch = () => {
  emit('filter', { ...filters });
};

const handleReset = () => {
  filters.batchNo = '';
  filters.productName = '';
  filters.warehouse = '';
  filters.status = '';
  filters.startDate = '';
  filters.endDate = '';
  emit('reset');
};
</script>

<template>
  <div class="batch-filter card">
    <div class="filter-grid">
      <div class="filter-item">
        <label class="filter-label">批次号</label>
        <input 
          v-model="filters.batchNo" 
          type="text" 
          class="input filter-input"
          placeholder="请输入批次号"
          @keyup.enter="handleSearch"
        />
      </div>
      
      <div class="filter-item">
        <label class="filter-label">产品名称</label>
        <input 
          v-model="filters.productName" 
          type="text" 
          class="input filter-input"
          placeholder="请输入产品名称"
          @keyup.enter="handleSearch"
        />
      </div>
      
      <div class="filter-item">
        <label class="filter-label">仓库</label>
        <select v-model="filters.warehouse" class="select filter-select">
          <option value="">全部仓库</option>
          <option v-for="wh in warehouses" :key="wh" :value="wh">{{ wh }}</option>
        </select>
      </div>
      
      <div class="filter-item">
        <label class="filter-label">状态</label>
        <select v-model="filters.status" class="select filter-select">
          <option v-for="opt in statusOptions" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </option>
        </select>
      </div>
      
      <div class="filter-item">
        <label class="filter-label">生产日期</label>
        <div class="date-range">
          <input 
            v-model="filters.startDate" 
            type="date" 
            class="input date-input"
          />
          <span class="date-separator">至</span>
          <input 
            v-model="filters.endDate" 
            type="date" 
            class="input date-input"
          />
        </div>
      </div>
      
      <div class="filter-item filter-actions">
        <label class="filter-label">&nbsp;</label>
        <div class="action-buttons">
          <button class="btn btn-primary" @click="handleSearch">
            搜索
          </button>
          <button class="btn" @click="handleReset">
            重置
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.batch-filter {
  margin-bottom: 16px;
}

.filter-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 16px;
}

.filter-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.filter-label {
  font-size: 14px;
  color: var(--text-secondary);
  font-weight: 500;
}

.filter-input,
.filter-select {
  width: 100%;
}

.date-range {
  display: flex;
  align-items: center;
  gap: 8px;
}

.date-input {
  flex: 1;
}

.date-separator {
  color: var(--text-secondary);
  font-size: 14px;
}

.filter-actions {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.action-buttons {
  display: flex;
  gap: 8px;
}

@media (max-width: 768px) {
  .filter-grid {
    grid-template-columns: 1fr;
  }
  
  .date-range {
    flex-wrap: wrap;
  }
  
  .date-input {
    min-width: 140px;
  }
}
</style>
