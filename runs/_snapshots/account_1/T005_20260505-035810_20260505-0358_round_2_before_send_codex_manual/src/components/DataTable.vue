<script setup lang="ts">
import { computed, ref, watch, type Ref } from 'vue';
import type { TableColumn, Pagination } from '@/types';

interface Props<T> {
  columns: TableColumn<T>[];
  data: T[];
  pagination?: Pagination;
  loading?: boolean;
  rowKey?: keyof T | ((row: T) => string | number);
  selectable?: boolean;
  selectedKeys?: (string | number)[];
}

interface Emits<T> {
  (e: 'update:selectedKeys', keys: (string | number)[]): void;
  (e: 'selection-change', rows: T[]): void;
  (e: 'page-change', page: number): void;
  (e: 'page-size-change', size: number): void;
  (e: 'sort-change', { key, order }: { key: string; order: 'asc' | 'desc' | null }): void;
}

const props = withDefaults(defineProps<Props<any>>(), {
  pagination: undefined,
  loading: false,
  rowKey: 'id',
  selectable: false,
  selectedKeys: () => [],
});

const emit = defineEmits<Emits<any>>();

const localSelectedKeys = ref<(string | number)[]>([]);

watch(
  () => props.selectedKeys,
  (newVal) => {
    localSelectedKeys.value = [...newVal];
  },
  { immediate: true }
);

const getRowKey = (row: any): string | number => {
  if (typeof props.rowKey === 'function') {
    return props.rowKey(row);
  }
  return row[props.rowKey];
};

const leftFixedColumns = computed(() => 
  props.columns.filter(col => col.fixed === 'left' || col.fixed === true)
);

const rightFixedColumns = computed(() => 
  props.columns.filter(col => col.fixed === 'right')
);

const scrollableColumns = computed(() => 
  props.columns.filter(col => col.fixed !== 'left' && col.fixed !== true && col.fixed !== 'right')
);

const getLeftFixedStyle = (index: number) => {
  const columns = props.columns.slice(0, props.selectable ? index + 1 : index);
  const left = columns.reduce((sum, col) => sum + (col.width || 100), 0);
  return { left: `${left}px`, position: 'sticky' as const, zIndex: 2 };
};

const getRightFixedStyle = (column: TableColumn<any>) => {
  const columns = props.columns.slice(props.columns.indexOf(column) + 1);
  const right = columns.reduce((sum, col) => sum + (col.width || 100), 0);
  return { right: `${right}px`, position: 'sticky' as const, zIndex: 2 };
};

const getCellValue = (row: any, column: TableColumn<any>): string | number => {
  if (column.render) {
    return column.render(row, column);
  }
  return row[column.key as keyof typeof row] ?? '';
};

const isAllSelected = computed(() => {
  if (props.data.length === 0) return false;
  return props.data.every(row => 
    localSelectedKeys.value.includes(getRowKey(row))
  );
});

const isIndeterminate = computed(() => {
  if (props.data.length === 0) return false;
  const selectedCount = props.data.filter(row => 
    localSelectedKeys.value.includes(getRowKey(row))
  ).length;
  return selectedCount > 0 && selectedCount < props.data.length;
});

const toggleAllSelection = () => {
  if (isAllSelected.value) {
    const dataKeys = props.data.map(getRowKey);
    localSelectedKeys.value = localSelectedKeys.value.filter(
      key => !dataKeys.includes(key)
    );
  } else {
    const newKeys = [...localSelectedKeys.value];
    props.data.forEach(row => {
      const key = getRowKey(row);
      if (!newKeys.includes(key)) {
        newKeys.push(key);
      }
    });
    localSelectedKeys.value = newKeys;
  }
  emit('update:selectedKeys', localSelectedKeys.value);
  emitSelectionChange();
};

const toggleRowSelection = (row: any) => {
  const key = getRowKey(row);
  const index = localSelectedKeys.value.indexOf(key);
  if (index > -1) {
    localSelectedKeys.value.splice(index, 1);
  } else {
    localSelectedKeys.value.push(key);
  }
  emit('update:selectedKeys', localSelectedKeys.value);
  emitSelectionChange();
};

const emitSelectionChange = () => {
  const selectedRows = props.data.filter(row => 
    localSelectedKeys.value.includes(getRowKey(row))
  );
  emit('selection-change', selectedRows);
};

const currentPage = computed({
  get: () => props.pagination?.current ?? 1,
  set: (val) => emit('page-change', val),
});

const pageSize = computed({
  get: () => props.pagination?.pageSize ?? 10,
  set: (val) => emit('page-size-change', val),
});

const total = computed(() => props.pagination?.total ?? 0);

const totalPages = computed(() => Math.ceil(total.value / pageSize.value));

const pageNumbers = computed(() => {
  const pages: (number | string)[] = [];
  const maxVisible = 5;
  let start = Math.max(1, currentPage.value - Math.floor(maxVisible / 2));
  let end = Math.min(totalPages.value, start + maxVisible - 1);
  
  if (end - start + 1 < maxVisible) {
    start = Math.max(1, end - maxVisible + 1);
  }
  
  if (start > 1) {
    pages.push(1);
    if (start > 2) pages.push('...');
  }
  
  for (let i = start; i <= end; i++) {
    pages.push(i);
  }
  
  if (end < totalPages.value) {
    if (end < totalPages.value - 1) pages.push('...');
    pages.push(totalPages.value);
  }
  
  return pages;
});

const goToPage = (page: number | string) => {
  if (typeof page === 'number' && page >= 1 && page <= totalPages.value) {
    currentPage.value = page;
  }
};

const pageSizeOptions = [10, 20, 50, 100];
</script>

<template>
  <div class="data-table-wrapper">
    <div v-if="loading" class="table-loading">
      <div class="loading-spinner"></div>
      <span>加载中...</span>
    </div>
    
    <div class="table-container">
      <table class="data-table">
        <thead>
          <tr>
            <th 
              v-if="selectable" 
              class="table-checkbox-cell table-header-cell"
              :style="getLeftFixedStyle(0)"
            >
              <input 
                type="checkbox" 
                :checked="isAllSelected"
                :indeterminate="isIndeterminate"
                @change="toggleAllSelection"
              />
            </th>
            <th 
              v-for="(column, index) in columns" 
              :key="column.key"
              class="table-header-cell"
              :class="{ 'sortable': column.sortable }"
              :style="{
                width: column.width ? `${column.width}px` : undefined,
                ...(column.fixed === 'left' || column.fixed === true 
                  ? getLeftFixedStyle(selectable ? index + 1 : index) 
                  : {}),
                ...(column.fixed === 'right' ? getRightFixedStyle(column) : {})
              }"
            >
              <span>{{ column.title }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="data.length === 0">
            <td 
              :colspan="columns.length + (selectable ? 1 : 0)" 
              class="table-empty-cell"
            >
              暂无数据
            </td>
          </tr>
          <tr v-else v-for="(row, rowIndex) in data" :key="getRowKey(row)" class="table-row">
            <td 
              v-if="selectable" 
              class="table-checkbox-cell"
              :style="getLeftFixedStyle(0)"
            >
              <input 
                type="checkbox" 
                :checked="localSelectedKeys.includes(getRowKey(row))"
                @change="toggleRowSelection(row)"
              />
            </td>
            <td 
              v-for="(column, colIndex) in columns" 
              :key="column.key"
              class="table-cell"
              :class="{ 'align-center': column.align === 'center', 'align-right': column.align === 'right' }"
              :style="{
                width: column.width ? `${column.width}px` : undefined,
                ...(column.fixed === 'left' || column.fixed === true 
                  ? getLeftFixedStyle(selectable ? colIndex + 1 : colIndex) 
                  : {}),
                ...(column.fixed === 'right' ? getRightFixedStyle(column) : {})
              }"
            >
              <slot 
                v-if="$slots[column.key as string]" 
                :name="column.key" 
                :row="row" 
                :column="column"
                :rowIndex="rowIndex"
              ></slot>
              <template v-else>{{ getCellValue(row, column) }}</template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    
    <div v-if="pagination" class="pagination-wrapper">
      <div class="pagination-info">
        共 <span class="info-highlight">{{ total }}</span> 条记录
      </div>
      <div class="pagination-controls">
        <select 
          v-model="pageSize" 
          class="select page-size-select"
        >
          <option v-for="size in pageSizeOptions" :key="size" :value="size">
            {{ size }}条/页
          </option>
        </select>
        <button 
          class="btn pagination-btn"
          :disabled="currentPage <= 1"
          @click="goToPage(currentPage - 1)"
        >
          上一页
        </button>
        <div class="page-numbers">
          <button 
            v-for="page in pageNumbers" 
            :key="page"
            class="btn page-number-btn"
            :class="{ 'is-active': page === currentPage }"
            :disabled="page === '...'"
            @click="goToPage(page)"
          >
            {{ page }}
          </button>
        </div>
        <button 
          class="btn pagination-btn"
          :disabled="currentPage >= totalPages"
          @click="goToPage(currentPage + 1)"
        >
          下一页
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.data-table-wrapper {
  position: relative;
  width: 100%;
}

.table-loading {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: rgba(255, 255, 255, 0.8);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  z-index: 10;
}

.loading-spinner {
  width: 32px;
  height: 32px;
  border: 3px solid var(--border-color);
  border-top-color: var(--primary-color);
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.table-container {
  overflow: auto;
  border: 1px solid var(--border-color);
  border-radius: 4px;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  min-width: max-content;
}

.table-header-cell {
  background-color: #fafafa;
  padding: 12px 16px;
  text-align: left;
  font-weight: 600;
  color: var(--text-color);
  border-bottom: 1px solid var(--border-color);
  white-space: nowrap;
  position: sticky;
  top: 0;
  z-index: 1;
}

.table-header-cell.sortable {
  cursor: pointer;
  user-select: none;
}

.table-header-cell.sortable:hover {
  color: var(--primary-color);
}

.table-row {
  background-color: var(--white);
  transition: background-color 0.2s;
}

.table-row:hover {
  background-color: #f5f5f5;
}

.table-cell {
  padding: 12px 16px;
  border-bottom: 1px solid var(--border-color);
  color: var(--text-color);
  white-space: nowrap;
  background-color: inherit;
}

.table-cell.align-center {
  text-align: center;
}

.table-cell.align-right {
  text-align: right;
}

.table-checkbox-cell {
  background-color: var(--white);
  padding: 12px 16px;
  border-bottom: 1px solid var(--border-color);
  text-align: center;
  width: 50px;
  min-width: 50px;
}

.table-checkbox-cell input[type="checkbox"] {
  width: 16px;
  height: 16px;
  cursor: pointer;
  accent-color: var(--primary-color);
}

.table-empty-cell {
  padding: 48px 16px;
  text-align: center;
  color: var(--text-secondary);
  border-bottom: 1px solid var(--border-color);
}

.pagination-wrapper {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 0;
  gap: 16px;
  flex-wrap: wrap;
}

.pagination-info {
  color: var(--text-secondary);
  font-size: 14px;
}

.info-highlight {
  color: var(--primary-color);
  font-weight: 600;
}

.pagination-controls {
  display: flex;
  align-items: center;
  gap: 12px;
}

.page-size-select {
  width: 100px;
}

.pagination-btn {
  min-width: 72px;
}

.page-numbers {
  display: flex;
  gap: 4px;
}

.page-number-btn {
  min-width: 36px;
  padding: 6px 8px;
}

.page-number-btn.is-active {
  background-color: var(--primary-color);
  color: var(--white);
  border-color: var(--primary-color);
}

.page-number-btn.is-active:hover {
  background-color: #40a9ff;
  border-color: #40a9ff;
}

.page-number-btn:disabled {
  cursor: default;
  opacity: 1;
}
</style>
