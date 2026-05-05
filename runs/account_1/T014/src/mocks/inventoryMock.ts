export interface InventoryBatch {
  id: string;
  batchNo: string;
  productName: string;
  quantity: number;
  warehouse: string;
  status: string;
}

export interface PaginatedResponse<T> {
  list: T[];
  total: number;
  pageNo: number;
  pageSize: number;
}

export interface Filters {
  productName?: string;
  warehouse?: string;
  status?: string;
}

const products = ['钢材A', '钢材B', '铝材C', '塑料D', '电子元件E', '包装材料F'];
const warehouses = ['仓库1', '仓库2', '仓库3'];
const statuses = ['在库', '调拨中', '盘点中'];

export function generateMockData(count: number = 50): InventoryBatch[] {
  const data: InventoryBatch[] = [];
  for (let i = 1; i <= count; i++) {
    data.push({
      id: `batch-${i}`,
      batchNo: `BATCH-${String(i).padStart(5, '0')}`,
      productName: products[i % products.length],
      quantity: Math.floor(((i * 17) % 1000) + 100),
      warehouse: warehouses[i % warehouses.length],
      status: statuses[i % statuses.length]
    });
  }
  return data;
}

export function createMockPaginatedResponse(
  data: InventoryBatch[],
  pageNo: number,
  pageSize: number,
  filters?: Filters
): PaginatedResponse<InventoryBatch> {
  let filteredData = [...data];
  
  if (filters) {
    if (filters.productName) {
      filteredData = filteredData.filter(item => 
        item.productName.includes(filters.productName!)
      );
    }
    if (filters.warehouse) {
      filteredData = filteredData.filter(item => 
        item.warehouse === filters.warehouse
      );
    }
    if (filters.status) {
      filteredData = filteredData.filter(item => 
        item.status === filters.status
      );
    }
  }
  
  const total = filteredData.length;
  const startIndex = (pageNo - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const list = filteredData.slice(startIndex, endIndex);
  
  return {
    list,
    total,
    pageNo,
    pageSize
  };
}

export const mockInventoryData = generateMockData(50);

export function getTestInventoryBatch(overrides: Partial<InventoryBatch> = {}): InventoryBatch {
  return {
    id: 'batch-1',
    batchNo: 'BATCH-00001',
    productName: '钢材A',
    quantity: 100,
    warehouse: '仓库1',
    status: '在库',
    ...overrides
  };
}

export function createTestPageData(pageNo: number, pageSize: number, total: number = 50) {
  const data = generateMockData(total);
  return createMockPaginatedResponse(data, pageNo, pageSize);
}
