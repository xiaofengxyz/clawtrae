<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import { useInventoryStore } from './stores/inventory';

const store = useInventoryStore();

// 本地筛选表单状态（用于双向绑定）
const filterForm = ref({
  productName: '',
  warehouse: '',
  status: ''
});

// 提交状态
const submitting = ref(false);

// 计算总页数
const totalPages = computed(() => {
  return Math.ceil(store.total / store.pageSize) || 1;
});

// 计算页码范围（用于显示）
const pageNumbers = computed(() => {
  const pages: number[] = [];
  const maxVisible = 5;
  let start = Math.max(1, store.currentPage - Math.floor(maxVisible / 2));
  let end = Math.min(totalPages.value, start + maxVisible - 1);
  
  if (end - start + 1 < maxVisible) {
    start = Math.max(1, end - maxVisible + 1);
  }
  
  for (let i = start; i <= end; i++) {
    pages.push(i);
  }
  return pages;
});

// 页面加载时获取数据
onMounted(() => {
  store.fetchList();
});

// 监听 store 中的 filters 变化，同步到本地表单
watch(() => store.filters, (newFilters) => {
  filterForm.value = { ...newFilters };
}, { deep: true });

// 应用筛选
async function handleApplyFilters() {
  await store.applyFilters(filterForm.value);
}

// 重置筛选
async function handleResetFilters() {
  const resetFilters = {
    productName: '',
    warehouse: '',
    status: ''
  };
  filterForm.value = { ...resetFilters };
  await store.applyFilters(resetFilters);
}

// 切换页码
async function handlePageChange(page: number) {
  if (page < 1 || page > totalPages.value) return;
  await store.changePage(page);
}

// 切换每页数量
async function handlePageSizeChange(event: Event) {
  const target = event.target as HTMLSelectElement;
  const size = parseInt(target.value, 10);
  await store.changePageSize(size);
}

// 切换单个选择
function handleToggleSelection(id: string) {
  store.toggleSelection(id);
}

// 切换当前页全选
function handleToggleCurrentPage() {
  store.toggleCurrentPageSelection();
}

// 清空选择
function handleClearSelection() {
  store.clearSelection();
}

// 提交选中项 - 关键修复：只提交实际选中的项
async function handleSubmitSelection() {
  if (store.totalSelectedCount === 0) {
    alert('请至少选择一项');
    return;
  }
  
  // 确认提交
  const confirmed = confirm(`确定要提交选中的 ${store.totalSelectedCount} 项吗？`);
  if (!confirmed) return;
  
  submitting.value = true;
  try {
    // 获取所有选中的 ID
    const selectedIds = store.getSelectedIds();
    console.log('提交的选中项 ID:', selectedIds);
    
    // 模拟 API 调用
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    alert(`成功提交 ${selectedIds.length} 项！`);
    
    // 提交成功后清空选择
    store.clearSelection();
    
    // 重新获取数据
    await store.fetchList();
  } catch (error) {
    console.error('提交失败:', error);
    alert('提交失败，请重试');
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <main class="inventory-container">
    <h1 class="page-title">仓库库存管理后台</h1>
    
    <!-- 筛选区域 -->
    <div class="filter-section">
      <div class="filter-row">
        <div class="filter-item">
          <label>产品名称：</label>
          <input 
            v-model="filterForm.productName" 
            placeholder="请输入产品名称" 
            class="filter-input"
          />
        </div>
        
        <div class="filter-item">
          <label>仓库：</label>
          <select v-model="filterForm.warehouse" class="filter-select">
            <option value="">全部</option>
            <option value="仓库1">仓库1</option>
            <option value="仓库2">仓库2</option>
            <option value="仓库3">仓库3</option>
          </select>
        </div>
        
        <div class="filter-item">
          <label>状态：</label>
          <select v-model="filterForm.status" class="filter-select">
            <option value="">全部</option>
            <option value="在库">在库</option>
            <option value="调拨中">调拨中</option>
            <option value="盘点中">盘点中</option>
          </select>
        </div>
        
        <div class="filter-actions">
          <button @click="handleApplyFilters" class="btn btn-primary">
            筛选
          </button>
          <button @click="handleResetFilters" class="btn btn-default">
            重置
          </button>
        </div>
      </div>
    </div>
    
    <!-- 操作栏 -->
    <div class="action-bar">
      <div class="selection-info">
        <span v-if="store.totalSelectedCount > 0">
          已选择 <strong>{{ store.totalSelectedCount }}</strong> 项
          <span v-if="store.currentPageSelectedCount > 0 && store.currentPageSelectedCount !== store.totalSelectedCount">
            （当前页 {{ store.currentPageSelectedCount }} 项）
          </span>
        </span>
        <span v-else>
          请选择要操作的项
        </span>
      </div>
      
      <div class="action-buttons">
        <button 
          v-if="store.totalSelectedCount > 0" 
          @click="handleClearSelection" 
          class="btn btn-default"
        >
          清空选择
        </button>
        <button 
          @click="handleSubmitSelection" 
          class="btn btn-success"
          :disabled="store.totalSelectedCount === 0 || submitting"
        >
          {{ submitting ? '提交中...' : '批量提交' }}
        </button>
      </div>
    </div>
    
    <!-- 数据表格 -->
    <div class="table-wrapper">
      <table class="data-table">
        <thead>
          <tr>
            <th class="checkbox-col">
              <input 
                type="checkbox" 
                :checked="store.isCurrentPageAllSelected"
                :indeterminate="store.isCurrentPageIndeterminate"
                @change="handleToggleCurrentPage"
              />
            </th>
            <th>批次号</th>
            <th>产品名称</th>
            <th>数量</th>
            <th>仓库</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="store.loading">
            <td colspan="7" class="loading-cell">
              加载中...
            </td>
          </tr>
          <tr v-else-if="store.list.length === 0">
            <td colspan="7" class="empty-cell">
              暂无数据
            </td>
          </tr>
          <tr v-else v-for="item in store.list" :key="item.id" :class="{ 'row-selected': store.selectedIds.has(item.id) }">
            <td class="checkbox-col">
              <input 
                type="checkbox" 
                :checked="store.selectedIds.has(item.id)"
                @change="handleToggleSelection(item.id)"
              />
            </td>
            <td>{{ item.batchNo }}</td>
            <td>{{ item.productName }}</td>
            <td>{{ item.quantity }}</td>
            <td>{{ item.warehouse }}</td>
            <td>
              <span :class="['status-badge', `status-${item.status}`]">
                {{ item.status }}
              </span>
            </td>
            <td class="action-col">
              <button class="btn btn-link">查看</button>
              <button class="btn btn-link">编辑</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    
    <!-- 分页区域 - 关键修复：使用正确的响应式绑定，避免 .value 问题 -->
    <div class="pagination-wrapper">
      <div class="pagination-info">
        共 <strong>{{ store.total }}</strong> 条记录，
        第 <strong>{{ store.currentPage }}</strong> / <strong>{{ totalPages }}</strong> 页
      </div>
      
      <div class="pagination-controls">
        <button 
          @click="handlePageChange(1)" 
          :disabled="store.currentPage === 1 || store.loading"
          class="page-btn"
        >
          首页
        </button>
        
        <button 
          @click="handlePageChange(store.currentPage - 1)" 
          :disabled="store.currentPage === 1 || store.loading"
          class="page-btn"
        >
          上一页
        </button>
        
        <template v-for="page in pageNumbers" :key="page">
          <button 
            v-if="page !== store.currentPage"
            @click="handlePageChange(page)"
            :disabled="store.loading"
            class="page-btn"
          >
            {{ page }}
          </button>
          <span v-else class="page-btn page-active">
            {{ page }}
          </span>
        </template>
        
        <button 
          @click="handlePageChange(store.currentPage + 1)" 
          :disabled="store.currentPage === totalPages || store.loading"
          class="page-btn"
        >
          下一页
        </button>
        
        <button 
          @click="handlePageChange(totalPages)" 
          :disabled="store.currentPage === totalPages || store.loading"
          class="page-btn"
        >
          末页
        </button>
        
        <div class="page-size-selector">
          <span>每页</span>
          <select 
            :value="store.pageSize" 
            @change="handlePageSizeChange"
            :disabled="store.loading"
            class="page-size-select"
          >
            <option :value="5">5</option>
            <option :value="10">10</option>
            <option :value="20">20</option>
            <option :value="50">50</option>
          </select>
          <span>条</span>
        </div>
      </div>
    </div>
  </main>
</template>

<style scoped>
.inventory-container {
  max-width: 1400px;
  margin: 0 auto;
  padding: 20px;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
}

.page-title {
  font-size: 24px;
  font-weight: 600;
  margin-bottom: 20px;
  color: #333;
}

.filter-section {
  background: #f5f7fa;
  padding: 20px;
  border-radius: 8px;
  margin-bottom: 20px;
}

.filter-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 20px;
}

.filter-item {
  display: flex;
  align-items: center;
  gap: 8px;
}

.filter-item label {
  font-size: 14px;
  color: #666;
  white-space: nowrap;
}

.filter-input,
.filter-select {
  padding: 8px 12px;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  font-size: 14px;
  min-width: 150px;
  outline: none;
  transition: border-color 0.2s;
}

.filter-input:focus,
.filter-select:focus {
  border-color: #409eff;
}

.filter-actions {
  display: flex;
  gap: 10px;
}

.btn {
  padding: 8px 16px;
  border: none;
  border-radius: 4px;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn-primary {
  background: #409eff;
  color: white;
}

.btn-primary:hover:not(:disabled) {
  background: #66b1ff;
}

.btn-default {
  background: #fff;
  color: #606266;
  border: 1px solid #dcdfe6;
}

.btn-default:hover:not(:disabled) {
  color: #409eff;
  border-color: #c6e2ff;
  background: #ecf5ff;
}

.btn-success {
  background: #67c23a;
  color: white;
}

.btn-success:hover:not(:disabled) {
  background: #85ce61;
}

.btn-link {
  background: transparent;
  color: #409eff;
  padding: 4px 8px;
}

.btn-link:hover:not(:disabled) {
  color: #66b1ff;
}

.action-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 15px;
  padding: 10px 0;
}

.selection-info {
  font-size: 14px;
  color: #666;
}

.selection-info strong {
  color: #409eff;
}

.action-buttons {
  display: flex;
  gap: 10px;
}

.table-wrapper {
  overflow-x: auto;
  margin-bottom: 20px;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  background: white;
}

.data-table th,
.data-table td {
  padding: 12px 15px;
  text-align: left;
  border-bottom: 1px solid #ebeef5;
}

.data-table th {
  background: #f5f7fa;
  font-weight: 600;
  color: #909399;
  font-size: 14px;
}

.data-table td {
  font-size: 14px;
  color: #606266;
}

.data-table tr:hover {
  background: #f5f7fa;
}

.row-selected {
  background: #ecf5ff !important;
}

.checkbox-col {
  width: 50px;
  text-align: center;
}

.action-col {
  white-space: nowrap;
}

.loading-cell,
.empty-cell {
  text-align: center;
  padding: 40px;
  color: #909399;
}

.status-badge {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 500;
}

.status-在库 {
  background: #e1f3d8;
  color: #67c23a;
}

.status-调拨中 {
  background: #fdf6ec;
  color: #e6a23c;
}

.status-盘点中 {
  background: #f4f4f5;
  color: #909399;
}

.pagination-wrapper {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 15px 0;
  flex-wrap: wrap;
  gap: 15px;
}

.pagination-info {
  font-size: 14px;
  color: #666;
}

.pagination-info strong {
  color: #333;
}

.pagination-controls {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

.page-btn {
  min-width: 32px;
  height: 32px;
  padding: 0 8px;
  border: 1px solid #dcdfe6;
  background: white;
  color: #606266;
  border-radius: 4px;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  justify-content: center;
}

.page-btn:hover:not(:disabled):not(.page-active) {
  color: #409eff;
  border-color: #409eff;
}

.page-btn:disabled {
  color: #c0c4cc;
  cursor: not-allowed;
}

.page-active {
  background: #409eff;
  color: white;
  border-color: #409eff;
  cursor: default;
}

.page-size-selector {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-left: 15px;
  font-size: 14px;
  color: #606266;
}

.page-size-select {
  padding: 4px 8px;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  font-size: 14px;
  outline: none;
  min-width: 60px;
}

.page-size-select:focus {
  border-color: #409eff;
}

.page-size-select:disabled {
  background: #f5f7fa;
  cursor: not-allowed;
}

@media (max-width: 768px) {
  .filter-row {
    flex-direction: column;
    align-items: stretch;
  }
  
  .filter-item {
    flex-direction: column;
    align-items: stretch;
  }
  
  .filter-actions {
    width: 100%;
  }
  
  .action-bar {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
  }
  
  .action-buttons {
    justify-content: flex-end;
  }
  
  .pagination-wrapper {
    flex-direction: column;
    align-items: stretch;
  }
  
  .pagination-controls {
    justify-content: center;
  }
}
</style>