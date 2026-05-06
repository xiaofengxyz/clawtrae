import { AuditEvent, AuditEventAction, DispatchOrder } from '../types';

export type CreateAuditEventOptions = Omit<
  AuditEvent,
  'id' | 'entityType' | 'operator' | 'operatorId' | 'timestamp' | 'ipAddress'
> & {
  entityType?: 'dispatch_order' | 'inventory' | 'warehouse_task';
  operator?: string;
  operatorId?: string;
  timestamp?: string;
  ipAddress?: string;
};

const DEFAULT_OPERATOR = '当前用户';
const DEFAULT_OPERATOR_ID = 'current-user';
const DEFAULT_IP_ADDRESS = '127.0.0.1';
const DEFAULT_ENTITY_TYPE = 'dispatch_order' as const;

export const createAuditEvent = (options: CreateAuditEventOptions): Omit<AuditEvent, 'id'> => {
  return {
    entityType: options.entityType || DEFAULT_ENTITY_TYPE,
    entityId: options.entityId,
    action: options.action,
    description: options.description,
    operator: options.operator || DEFAULT_OPERATOR,
    operatorId: options.operatorId || DEFAULT_OPERATOR_ID,
    timestamp: options.timestamp || new Date().toISOString(),
    details: options.details || {},
    ipAddress: options.ipAddress || DEFAULT_IP_ADDRESS,
  };
};

type ReassignDetails = {
  fromCarrierId: string | null;
  fromCarrierName: string | null;
  toCarrierId: string;
  toCarrierName: string;
  orderNo: string;
};

export const createReassignAuditEvent = (
  order: DispatchOrder,
  newCarrierId: string,
  newCarrierName: string,
  options?: Partial<CreateAuditEventOptions>
): Omit<AuditEvent, 'id'> => {
  const fromCarrierName = order.carrierName || '未分配';
  const details: ReassignDetails = {
    fromCarrierId: order.carrierId,
    fromCarrierName: order.carrierName,
    toCarrierId: newCarrierId,
    toCarrierName: newCarrierName,
    orderNo: order.orderNo,
  };

  return createAuditEvent({
    entityType: 'dispatch_order',
    entityId: order.id,
    action: 'reassign',
    description: `改派调度单从 ${fromCarrierName} 到 ${newCarrierName}`,
    details,
    ...options,
  });
};

export const createStatusChangeAuditEvent = (
  orderId: string,
  fromStatus: string,
  toStatus: string,
  options?: Partial<CreateAuditEventOptions>
): Omit<AuditEvent, 'id'> => {
  return createAuditEvent({
    entityType: 'dispatch_order',
    entityId: orderId,
    action: 'status_change',
    description: `状态变更从 ${fromStatus} 到 ${toStatus}`,
    details: { fromStatus, toStatus },
    ...options,
  });
};

export const createPriorityChangeAuditEvent = (
  orderId: string,
  fromPriority: string,
  toPriority: string,
  options?: Partial<CreateAuditEventOptions>
): Omit<AuditEvent, 'id'> => {
  return createAuditEvent({
    entityType: 'dispatch_order',
    entityId: orderId,
    action: 'priority_change',
    description: `优先级变更从 ${fromPriority} 到 ${toPriority}`,
    details: { fromPriority, toPriority },
    ...options,
  });
};

export const createCreateAuditEvent = (
  order: DispatchOrder,
  options?: Partial<CreateAuditEventOptions>
): Omit<AuditEvent, 'id'> => {
  return createAuditEvent({
    entityType: 'dispatch_order',
    entityId: order.id,
    action: 'create',
    description: '创建调度单',
    details: { orderNo: order.orderNo, status: order.status },
    ...options,
  });
};

export const createAssignAuditEvent = (
  order: DispatchOrder,
  carrierId: string,
  carrierName: string,
  options?: Partial<CreateAuditEventOptions>
): Omit<AuditEvent, 'id'> => {
  return createAuditEvent({
    entityType: 'dispatch_order',
    entityId: order.id,
    action: 'assign',
    description: `分配承运商: ${carrierName}`,
    details: { from: null, to: carrierId, carrierName },
    ...options,
  });
};

export const createCancelAuditEvent = (
  orderId: string,
  reason?: string,
  options?: Partial<CreateAuditEventOptions>
): Omit<AuditEvent, 'id'> => {
  return createAuditEvent({
    entityType: 'dispatch_order',
    entityId: orderId,
    action: 'cancel',
    description: reason ? `取消调度单: ${reason}` : '取消调度单',
    details: reason ? { reason } : {},
    ...options,
  });
};
