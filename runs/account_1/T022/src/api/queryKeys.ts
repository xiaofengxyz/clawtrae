import { DispatchOrderListParams, AuditEventListParams } from './dispatch';

export const queryKeys = {
  dispatch: {
    all: ['dispatch'] as const,
    orders: (params?: DispatchOrderListParams) => [...queryKeys.dispatch.all, 'orders', params] as const,
    order: (orderId: string) => [...queryKeys.dispatch.all, 'order', orderId] as const,
    warehouses: () => [...queryKeys.dispatch.all, 'warehouses'] as const,
    carriers: () => [...queryKeys.dispatch.all, 'carriers'] as const,
    auditEvents: (params?: AuditEventListParams) => [...queryKeys.dispatch.all, 'auditEvents', params] as const,
  },
} as const;

export type DispatchQueryKeys = typeof queryKeys;
