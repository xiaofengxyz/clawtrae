<script setup lang="ts">
import { onMounted, computed, ref } from 'vue';
import { useInventoryStore } from '@/stores/inventory';
import { storeToRefs } from 'pinia';
import DataTable from '@/components/DataTable.vue';
import BatchFilter from '@/components/BatchFilter.vue';
import TransferDraftModal from '@/components/TransferDraftModal.vue';
import type { TableColumn, InventoryBatch, TransferDraft, BatchFilter } from '@/types';

const inventoryStore = useInventoryStore();
const {
  paginatedBatches,
  selectedBatchIds,
  loading,
  error,
  pagination,
  statusText,
  statusClass,
  drafts,
  draftStatusText,
  draftStatusClass,
} = storeToRefs(inventoryStore);

const {
  asyncLoadBatches,
  getSelectedBatches,
  clearSelection,
  setFilters,
  resetFilters,
  setPage,
  setPageSize,
  deleteDraft,
  getDraftById,
} = inventoryStore;

const activeTab = ref<'inventory' | 'drafts'>('inventory');
const showDraftModal = ref(false);
const editingDraft = ref<TransferDraft | null>(null);

const columns = computed<TableColumn<InventoryBatch>[]>(() => [
  {
    key: 'batchNo',
    title: '批次号',
    width: 160,
    fixed: 'left',
  },
  {
    key: 'productName',
    title: '产品名称',
    width: 150,
  },
  {
    key: 'productCode',
    title: '产品编码',
    width: 120,
  },
  {
    key: 'quantity',
    title: '库存数量',
    width: 100,
    align: 'right',
  },
  {
    key: 'warehouse',
    title: '仓库',
    width: 80,
    align: 'center',
  },
  {
    key: 'location',
    title: '库位',
    width: 80,
    align: 'center',
  },
  {
    key: 'productionDate',
    title: '生产日期',
    width: 120,
  },
  {
    key: 'expiryDate',
    title: '有效期至',
    width: 120,
  },
  {
    key: 'status',
    title: '状态',
    width: 100,
    fixed: 'right',
    align: 'center',
  },
]);

const draftColumns = computed<TableColumn<TransferDraft>[]>(() => [
  {
    key: 'title',
    title: '调拨单标题',
    width: 200,
    fixed: 'left',
  },
  {
    key: 'itemCount',
    title: '明细条数',
    width: 100,
    align: 'center',
    render: (row) => row.items.length,
  },
  {
    key: 'fromWarehouse',
    title: '调出仓库',
    width: 100,
    align: 'center',
  },
  {
    key: 'toWarehouse',
    title: '调入仓库',
    width: 100,
    align: 'center',
  },
  {
    key: 'status',
    title: '状态',
    width: 100,
    align: 'center',
  },
  {
    key: 'createTime',
    title: '创建时间',
    width: 180,
    render: (row) => new Date(row.createTime).toLocaleString('zh-CN'),
  },
  {
    key: 'updateTime',
    title: '更新时间',
    width: 180,
    render: (row) => new Date(row.updateTime).toLocaleString('zh-CN'),
  },
  {
    key: 'actions',
    title: '操作',
    width: 180,
    fixed: 'right',
    align: 'center',
  },
]);

const handleFilter = (filters: BatchFilter) => {
  setFilters(filters);
};

const handleReset = () => {
  resetFilters();
};

const handlePageChange = (page: number) => {
  setPage(page);
};

const handlePageSizeChange = (size: number) => {
  setPageSize(size);
};

const openNewDraftModal = () => {
  editingDraft.value = null;
  showDraftModal.value = true;
};

const editDraft = (id: string) => {
  const draft = getDraftById(id);
  if (draft) {
    editingDraft.value = { ...draft };
    showDraftModal.value = true;
  }
};

const confirmDeleteDraft = (id: string) => {
  if (confirm('确定要删除这个调拨草稿吗？此操作不可恢复。')) {
    deleteDraft(id);
  }
};

const onDraftSaved = () => {
  clearSelection();
};

const onDraftSubmitted = () => {
  clearSelection();
};

const tablePagination = computed(() => ({
  current: pagination.value.current,
  pageSize: pagination.value.pageSize,
  total: pagination.value.total,
}));

const selectedBatchesForTransfer = computed(() => getSelectedBatches());

onMounted(async () => {
  await asyncLoadBatches(50);
});
</script>

<template>
  <div class="app-container">
    <header class="app-header">
      <h1 class="app-title">{{ import.meta.env.VITE_APP_TITLE }}</h1>
    </header>
    
    <main class="app-main">
      <div class="tab-nav">
        <button 
          class="tab-btn" 
          :class="{ 'is-active': activeTab === 'inventory' }"
          @click="activeTab = 'inventory'"
        >
          库存批次
        </button>
        <button 
          class="tab-btn" 
          :class="{ 'is-active': activeTab === 'drafts' }"
          @click="activeTab = 'drafts'"
        >
          调拨草稿
        </button>
      </div>
      
      <div v-if="activeTab === 'inventory'" class="inventory-section">
        <BatchFilter 
          @filter="handleFilter"
          @reset="handleReset"
        />
        
        <div class="toolbar">
          <div class="selection-info">
            已选择 <span class="selection-count">{{ selectedBatchIds.length }}</span> 项
          </div>
          <div class="toolbar-actions">
            <button 
              class="btn" 
              :disabled="selectedBatchIds.length === 0"
              @click="clearSelection"
            >
              取消选择
            </button>
            <button 
              class="btn btn-primary" 
              :disabled="selectedBatchIds.length === 0"
              @click="openNewDraftModal"
            >
              批量调拨
            </button>
          </div>
        </div>
        
        <div v-if="error" class="error-message">
          {{ error }}
        </div>
        
        <DataTable
          :columns="columns"
          :data="paginatedBatches"
          :pagination="tablePagination"
          :loading="loading"
          :selectable="true"
          v-model:selectedKeys="selectedBatchIds"
          @page-change="handlePageChange"
          @page-size-change="handlePageSizeChange"
        >
          <template #status="{ row }">
            <span class="status-badge" :class="statusClass(row.status)">
              {{ statusText(row.status) }}
            </span>
          </template>
        </DataTable>
      </div>
      
      <div v-else class="drafts-section">
        <div class="drafts-toolbar">
          <button class="btn btn-primary" @click="openNewDraftModal">
            新建调拨单
          </button>
        </div>
        
        <DataTable
          :columns="draftColumns"
          :data="drafts"
          rowKey="id"
        >
          <template #status="{ row }">
            <span class="draft-status-badge" :class="draftStatusClass(row.status)">
              {{ draftStatusText(row.status) }}
            </span>
          </template>
          
          <template #actions="{ row }">
            <div class="actions-cell">
              <button 
                v-if="row.status === 'draft'"
                class="btn btn-action"
                @click="editDraft(row.id)"
              >
                编辑
              </button>
              <button 
                v-if="row.status === 'draft'"
                class="btn btn-action btn-danger"
                @click="confirmDeleteDraft(row.id)"
              >
                删除
              </button>
              <span v-else class="no-actions">-</span>
            </div>
          </template>
        </DataTable>
      </div>
    </main>
    
    <TransferDraftModal
      v-model="showDraftModal"
      :selectedBatches="selectedBatchesForTransfer"
      :editDraft="editingDraft"
      @saved="onDraftSaved"
      @submitted="onDraftSubmitted"
    />
  </div>
</template>

<style scoped>
.app-container {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.app-header {
  background-color: var(--white);
  border-bottom: 1px solid var(--border-color);
  padding: 16px 24px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.05);
}

.app-title {
  font-size: 20px;
  font-weight: 600;
  color: var(--text-color);
  margin: 0;
}

.app-main {
  flex: 1;
  padding: 24px;
}

.tab-nav {
  display: flex;
  gap: 8px;
  margin-bottom: 24px;
  border-bottom: 1px solid var(--border-color);
}

.tab-btn {
  padding: 12px 24px;
  border: none;
  background: none;
  font-size: 14px;
  color: var(--text-secondary);
  cursor: pointer;
  border-bottom: 2px solid transparent;
  margin-bottom: -1px;
  transition: all 0.3s;
}

.tab-btn:hover {
  color: var(--primary-color);
}

.tab-btn.is-active {
  color: var(--primary-color);
  border-bottom-color: var(--primary-color);
  font-weight: 600;
}

.inventory-section,
.drafts-section {
  background-color: var(--white);
  border-radius: 8px;
  padding: 24px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
}

.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
  gap: 16px;
  flex-wrap: wrap;
}

.selection-info {
  font-size: 14px;
  color: var(--text-secondary);
}

.selection-count {
  color: var(--primary-color);
  font-weight: 600;
}

.toolbar-actions {
  display: flex;
  gap: 8px;
}

.error-message {
  background-color: #fff2f0;
  border: 1px solid #ffccc7;
  border-radius: 4px;
  padding: 12px 16px;
  color: var(--error-color);
  margin-bottom: 16px;
}

.status-badge {
  display: inline-block;
  padding: 4px 12px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 500;
}

.status-normal {
  background-color: #f6ffed;
  color: #52c41a;
}

.status-warning {
  background-color: #fffbe6;
  color: #faad14;
}

.status-expired {
  background-color: #fff2f0;
  color: #ff4d4f;
}

.drafts-toolbar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 16px;
}

.draft-status-badge {
  display: inline-block;
  padding: 4px 12px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 500;
}

.draft-draft {
  background-color: #f0f0f0;
  color: #666;
}

.draft-pending {
  background-color: #e6f7ff;
  color: #1890ff;
}

.draft-approved {
  background-color: #f6ffed;
  color: #52c41a;
}

.draft-rejected {
  background-color: #fff2f0;
  color: #ff4d4f;
}

.actions-cell {
  display: flex;
  gap: 8px;
  justify-content: center;
  align-items: center;
}

.btn-action {
  padding: 4px 12px;
  font-size: 12px;
  border: none;
  background: none;
  color: var(--primary-color);
  cursor: pointer;
}

.btn-action:hover {
  text-decoration: underline;
}

.btn-action.btn-danger {
  color: var(--error-color);
}

.no-actions {
  color: var(--text-secondary);
}

@media (max-width: 768px) {
  .app-main {
    padding: 16px;
  }
  
  .inventory-section,
  .drafts-section {
    padding: 16px;
  }
  
  .toolbar {
    flex-direction: column;
    align-items: flex-start;
  }
  
  .toolbar-actions {
    width: 100%;
  }
  
  .toolbar-actions .btn {
    flex: 1;
  }
}
</style>
