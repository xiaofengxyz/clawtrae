export type Warehouse = {
  id: string;
  name: string;
  code: string;
  location: string;
};

export type Carrier = {
  id: string;
  name: string;
  code: string;
  type: 'express' | 'logistics' | 'self';
};

export type DispatchOrderStatus = 
  | 'pending'
  | 'assigned'
  | 'in_transit'
  | 'delivered'
  | 'cancelled'
  | 'exception';

export type DispatchOrderPriority = 'low' | 'medium' | 'high' | 'urgent';

export type DispatchOrder = {
  id: string;
  orderNo: string;
  status: DispatchOrderStatus;
  priority: DispatchOrderPriority;
  warehouseId: string;
  warehouseName: string;
  carrierId: string | null;
  carrierName: string | null;
  origin: string;
  destination: string;
  estimatedDepartureTime: string;
  estimatedArrivalTime: string;
  actualDepartureTime: string | null;
  actualArrivalTime: string | null;
  items: {
    sku: string;
    name: string;
    quantity: number;
    unit: string;
  }[];
  totalWeight: number;
  totalVolume: number;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  assignedBy: string | null;
  remark: string | null;
};

export type AuditEventAction = 
  | 'create'
  | 'update'
  | 'assign'
  | 'reassign'
  | 'cancel'
  | 'status_change'
  | 'priority_change';

export type AuditEvent = {
  id: string;
  entityType: 'dispatch_order' | 'inventory' | 'warehouse_task';
  entityId: string;
  action: AuditEventAction;
  description: string;
  operator: string;
  operatorId: string;
  timestamp: string;
  details: Record<string, unknown>;
  ipAddress: string;
};

export type GroupByType = 'warehouse' | 'carrier';

export type DragDropItem = {
  type: 'dispatch_order';
  order: DispatchOrder;
  sourceGroupId: string;
};

export type NotificationType = 'success' | 'error' | 'warning' | 'info';

export type Notification = {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  timestamp: number;
  read: boolean;
};
