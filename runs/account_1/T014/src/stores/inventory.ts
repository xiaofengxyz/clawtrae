import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { requestJson } from '../api/client';

// 定义库存批次类型
interface InventoryBatch {
  id: string;
  batchNo: string;
  productName: string;
  quantity: number;
  warehouse: string;
  status: string;
}

// 定义分页响应类型
interface PaginatedResponse<T> {
  list: T[];
  total: number;
  pageNo: number;
  pageSize: number;
}

let cachedMockData: InventoryBatch[] | null = null;

function generateMockData(): InventoryBatch[] {
  if (cachedMockData) {
    return cachedMockData;
  }
  
  const products = ['钢材A', '钢材B', '铝材C', '塑料D', '电子元件E', '包装材料F'];
  const warehouses = ['仓库1', '仓库2', '仓库3'];
  const statuses = ['在库', '调拨中', '盘点中'];
  
  const data: InventoryBatch[] = [];
  for (let i = 1; i <= 50; i++) {
    data.push({
      id: `batch-${i}`,
      batchNo: `BATCH-${String(i).padStart(5, '0')}`,
      productName: products[i % products.length],
      quantity: Math.floor(((i * 17) % 1000) + 100),
      warehouse: warehouses[i % warehouses.length],
      status: statuses[i % statuses.length]
    });
  }
  
  cachedMockData = data;
  return data;
}

// 模拟后端分页接口
function mockPaginatedApi(
  pageNo: number,
  pageSize: number,
  filters?: { productName?: string; warehouse?: string; status?: string }
): PaginatedResponse<InventoryBatch> {
  let allData = generateMockData();
  
  // 应用筛选条件
  if (filters) {
    if (filters.productName) {
      allData = allData.filter(item => item.productName.includes(filters.productName!));
    }
    if (filters.warehouse) {
      allData = allData.filter(item => item.warehouse === filters.warehouse);
    }
    if (filters.status) {
      allData = allData.filter(item => item.status === filters.status);
    }
  }
  
  // 计算分页
  const total = allData.length;
  const startIndex = (pageNo - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const list = allData.slice(startIndex, endIndex);
  
  return {
    list,
    total,
    pageNo,
    pageSize
  };
}

export const useInventoryStore = defineStore('inventory', () => {
  // 分页状态
  const currentPage = ref(1);
  const pageSize = ref(10);
  const total = ref(0);
  const list = ref<InventoryBatch[]>([]);
  const loading = ref(false);
  
  // 筛选条件
  const filters = ref({
    productName: '',
    warehouse: '',
    status: ''
  });
  
  // 批量选择状态 - 使用 Set 持久化选中状态，避免跨页问题
  const selectedIds = ref(new Set<string>());
  
  // 计算属性：当前页选中的数量
  const currentPageSelectedCount = computed(() => {
    return list.value.filter(item => selectedIds.value.has(item.id)).length;
  });
  
  // 计算属性：总选中数量
  const totalSelectedCount = computed(() => {
    return selectedIds.value.size;
  });
  
  // 计算属性：当前页是否全选
  const isCurrentPageAllSelected = computed(() => {
    if (list.value.length === 0) return false;
    return list.value.every(item => selectedIds.value.has(item.id));
  });
  
  // 计算属性：当前页是否部分选中
  const isCurrentPageIndeterminate = computed(() => {
    if (list.value.length === 0) return false;
    const selectedCount = currentPageSelectedCount.value;
    return selectedCount > 0 && selectedCount < list.value.length;
  });

  // 获取数据列表 - 关键修复：确保筛选后更新总数
  async function fetchList() {
    loading.value = true;
    try {
      // 模拟 API 调用
      const response = mockPaginatedApi(
        currentPage.value,
        pageSize.value,
        filters.value
      );
      
      // 更新列表和总数 - 关键修复：确保总数在筛选后更新
      list.value = response.list;
      total.value = response.total;
      
      // 验证分页参数是否一致（根据编码经验，这是常见问题点）
      if (response.pageNo !== currentPage.value) {
        console.warn('分页参数不一致：响应 pageNo 与请求不一致');
      }
    } catch (error) {
      console.error('获取列表失败:', error);
    } finally {
      loading.value = false;
    }
  }

  // 切换筛选条件 - 关键修复：重置到第一页、清空选中项并重新获取数据
  async function applyFilters(newFilters: typeof filters.value) {
    filters.value = { ...newFilters };
    currentPage.value = 1;
    clearSelection();
    await fetchList();
  }

  // 切换页码
  async function changePage(page: number) {
    if (page < 1) return;
    currentPage.value = page;
    await fetchList();
  }

  // 切换每页数量 - 重置到第一页并清空选中项
  async function changePageSize(size: number) {
    pageSize.value = size;
    currentPage.value = 1;
    clearSelection();
    await fetchList();
  }

  // 切换单个选择 - 关键修复：使用 Set 持久化，避免跨页问题
  function toggleSelection(id: string) {
    if (selectedIds.value.has(id)) {
      selectedIds.value.delete(id);
    } else {
      selectedIds.value.add(id);
    }
  }

  // 切换当前页全选/取消全选
  function toggleCurrentPageSelection() {
    if (isCurrentPageAllSelected.value) {
      // 取消当前页全选
      list.value.forEach(item => selectedIds.value.delete(item.id));
    } else {
      // 全选当前页
      list.value.forEach(item => selectedIds.value.add(item.id));
    }
  }

  // 清空所有选择
  function clearSelection() {
    selectedIds.value.clear();
  }

  // 获取选中的批次列表 - 关键修复：只返回实际存在的选中项
  function getSelectedBatches(): InventoryBatch[] {
    // 这里我们可以做更复杂的处理，比如从全量数据中获取
    // 但为了简单，我们先返回当前列表中选中的项
    // 实际应用中，可能需要从缓存或重新获取
    return list.value.filter(item => selectedIds.value.has(item.id));
  }

  // 获取所有选中的 ID 数组
  function getSelectedIds(): string[] {
    return Array.from(selectedIds.value);
  }

  return {
    // 状态
    currentPage,
    pageSize,
    total,
    list,
    loading,
    filters,
    selectedIds,
    
    // 计算属性
    currentPageSelectedCount,
    totalSelectedCount,
    isCurrentPageAllSelected,
    isCurrentPageIndeterminate,
    
    // 方法
    fetchList,
    applyFilters,
    changePage,
    changePageSize,
    toggleSelection,
    toggleCurrentPageSelection,
    clearSelection,
    getSelectedBatches,
    getSelectedIds
  };
});