import type { InventoryBatch, TransferDraft } from '@/types';

const warehouses = ['A仓', 'B仓', 'C仓', 'D仓'];
const locations = ['A-01', 'A-02', 'B-01', 'B-02', 'C-01', 'D-01'];

const productData = [
  { name: '笔记本电脑', code: 'PROD001' },
  { name: '无线鼠标', code: 'PROD002' },
  { name: '机械键盘', code: 'PROD003' },
  { name: '显示器', code: 'PROD004' },
  { name: '耳机', code: 'PROD005' },
  { name: 'USB集线器', code: 'PROD006' },
  { name: '移动硬盘', code: 'PROD007' },
  { name: '路由器', code: 'PROD008' },
];

function generateBatchNo(index: number): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `B${year}${month}${day}${String(index).padStart(4, '0')}`;
}

function generateDate(daysAgo: number): string {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return date.toISOString().split('T')[0];
}

function getStatus(productionDate: string, expiryDate: string): InventoryBatch['status'] {
  const now = new Date();
  const expiry = new Date(expiryDate);
  const diffDays = Math.ceil((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  
  if (diffDays <= 0) return 'expired';
  if (diffDays <= 30) return 'warning';
  return 'normal';
}

export function generateMockInventoryBatches(count: number = 50): InventoryBatch[] {
  const batches: InventoryBatch[] = [];
  
  for (let i = 1; i <= count; i++) {
    const product = productData[Math.floor(Math.random() * productData.length)];
    const warehouse = warehouses[Math.floor(Math.random() * warehouses.length)];
    const location = locations[Math.floor(Math.random() * locations.length)];
    const productionDaysAgo = Math.floor(Math.random() * 365);
    const expiryDaysLater = Math.floor(Math.random() * 365) + 30;
    
    const productionDate = generateDate(productionDaysAgo);
    const expiryDate = generateDate(-expiryDaysLater);
    const status = getStatus(productionDate, expiryDate);
    
    batches.push({
      id: `batch-${i}`,
      batchNo: generateBatchNo(i),
      productName: product.name,
      productCode: product.code,
      quantity: Math.floor(Math.random() * 1000) + 1,
      unit: '个',
      warehouse,
      location,
      productionDate,
      expiryDate,
      status,
      createTime: generateDate(Math.floor(Math.random() * 30)),
      updateTime: generateDate(Math.floor(Math.random() * 7)),
    });
  }
  
  return batches;
}

export function generateMockTransferDrafts(count: number = 5): TransferDraft[] {
  const drafts: TransferDraft[] = [];
  const now = new Date();
  
  for (let i = 1; i <= count; i++) {
    const itemCount = Math.floor(Math.random() * 5) + 1;
    const items = [];
    const fromWarehouse = warehouses[Math.floor(Math.random() * warehouses.length)];
    let toWarehouse = warehouses[Math.floor(Math.random() * warehouses.length)];
    while (toWarehouse === fromWarehouse) {
      toWarehouse = warehouses[Math.floor(Math.random() * warehouses.length)];
    }
    
    for (let j = 0; j < itemCount; j++) {
      const product = productData[Math.floor(Math.random() * productData.length)];
      items.push({
        batchId: `batch-${Math.floor(Math.random() * 50) + 1}`,
        batchNo: generateBatchNo(Math.floor(Math.random() * 100)),
        productName: product.name,
        productCode: product.code,
        quantity: Math.floor(Math.random() * 100) + 1,
        unit: '个',
        fromWarehouse,
        toWarehouse,
      });
    }
    
    const createDate = new Date(now);
    createDate.setDate(createDate.getDate() - Math.floor(Math.random() * 14));
    
    const statuses: TransferDraft['status'][] = ['draft', 'pending', 'approved', 'rejected'];
    const status = statuses[Math.floor(Math.random() * statuses.length)];
    
    drafts.push({
      id: `draft-${i}`,
      title: `调拨单-${String(i).padStart(4, '0')}`,
      items,
      fromWarehouse,
      toWarehouse,
      status,
      createTime: createDate.toISOString(),
      updateTime: createDate.toISOString(),
      remark: status === 'rejected' ? '库存不足，无法调拨' : undefined,
    });
  }
  
  return drafts;
}
