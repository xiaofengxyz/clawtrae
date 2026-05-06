export enum EventType {
  DELAYED_ORDER = 'DELAYED_ORDER',
  INVENTORY_ALERT = 'INVENTORY_ALERT',
  CS_ESCALATION = 'CS_ESCALATION',
}

export enum EventPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum EventStatus {
  ACTIVE = 'active',
  ACKNOWLEDGED = 'acknowledged',
  RESOLVED = 'resolved',
  DISMISSED = 'dismissed',
}

export interface BaseEvent {
  id: string;
  type: EventType;
  priority: EventPriority;
  status: EventStatus;
  createdAt: Date;
  updatedAt: Date;
  acknowledgedBy?: string;
  acknowledgedAt?: Date;
  resolvedBy?: string;
  resolvedAt?: Date;
  metadata?: Record<string, unknown>;
}

export interface DelayedOrderEvent extends BaseEvent {
  type: EventType.DELAYED_ORDER;
  orderId: string;
  orderNumber: string;
  customerName: string;
  expectedDeliveryTime: Date;
  actualDeliveryTime: Date;
  delayMinutes: number;
  delayReason: string;
  warehouseId: string;
  warehouseName: string;
  items: Array<{
    sku: string;
    name: string;
    quantity: number;
  }>;
}

export interface InventoryAlertEvent extends BaseEvent {
  type: EventType.INVENTORY_ALERT;
  sku: string;
  productName: string;
  warehouseId: string;
  warehouseName: string;
  currentStock: number;
  threshold: number;
  reorderPoint: number;
  reorderQuantity: number;
  supplierId?: string;
  supplierName?: string;
  lastRestockDate?: Date;
  nextExpectedDelivery?: Date;
}

export interface CSEscalationEvent extends BaseEvent {
  type: EventType.CS_ESCALATION;
  ticketId: string;
  ticketNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  subject: string;
  description: string;
  initialAgentId: string;
  initialAgentName: string;
  escalationReason: string;
  escalationLevel: number;
  assignedTeamId: string;
  assignedTeamName: string;
  responseDeadline?: Date;
  relatedOrderId?: string;
}

export type Event = DelayedOrderEvent | InventoryAlertEvent | CSEscalationEvent;

export interface EventFilter {
  types?: EventType[];
  priorities?: EventPriority[];
  statuses?: EventStatus[];
  startDate?: Date;
  endDate?: Date;
  searchTerm?: string;
}

export interface EventStats {
  total: number;
  byType: Record<EventType, number>;
  byPriority: Record<EventPriority, number>;
  byStatus: Record<EventStatus, number>;
  newToday: number;
  resolvedToday: number;
  avgResolutionTimeMinutes?: number;
}

export interface EventServiceConfig {
  url: string;
  apiKey: string;
  mockEnabled: boolean;
  refreshIntervalMs: number;
  maxEvents: number;
}
