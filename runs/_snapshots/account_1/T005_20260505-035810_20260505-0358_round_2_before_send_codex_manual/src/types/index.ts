export interface InventoryBatch {
  id: string;
  batchNo: string;
  productName: string;
  productCode: string;
  quantity: number;
  unit: string;
  warehouse: string;
  location: string;
  productionDate: string;
  expiryDate: string;
  status: 'normal' | 'warning' | 'expired';
  createTime: string;
  updateTime: string;
}

export interface TransferItem {
  batchId: string;
  batchNo: string;
  productName: string;
  productCode: string;
  quantity: number;
  unit: string;
  fromWarehouse: string;
  toWarehouse: string;
}

export interface TransferDraft {
  id: string;
  title: string;
  items: TransferItem[];
  fromWarehouse: string;
  toWarehouse: string;
  status: 'draft' | 'pending' | 'approved' | 'rejected';
  createTime: string;
  updateTime: string;
  remark?: string;
}

export interface BatchFilter {
  batchNo?: string;
  productName?: string;
  warehouse?: string;
  status?: InventoryBatch['status'] | '';
  startDate?: string;
  endDate?: string;
}

export interface TableColumn<T> {
  key: keyof T | string;
  title: string;
  width?: number;
  fixed?: 'left' | 'right' | boolean;
  sortable?: boolean;
  align?: 'left' | 'center' | 'right';
  render?: (row: T, column: TableColumn<T>) => string | number;
}

export interface Pagination {
  current: number;
  pageSize: number;
  total: number;
}
