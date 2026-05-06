import React from 'react';
import { useQuery, useMutation, useQueryClient, UseQueryResult, UseMutationResult } from '@tanstack/react-query';
import { DispatchOrder, Warehouse, Carrier, GroupByType } from '../types';
import { 
  getDispatchOrders, 
  getWarehouses, 
  getCarriers, 
  reassignDispatchOrder,
  mockDispatchOrders, 
  mockWarehouses, 
  mockCarriers,
  DispatchOrderListParams,
  ReassignDispatchParams
} from '../api/dispatch';
import { queryKeys } from '../api/queryKeys';
import { useOpsStore } from '../state/useOpsStore';
import { 
  createReassignSuccessNotification, 
  createReassignErrorNotification 
} from '../utils/errorUtils';
import { createReassignAuditEvent } from '../utils/auditEventFactory';

export const useDispatchOrders = (
  params?: DispatchOrderListParams
): UseQueryResult<DispatchOrder[], Error> => {
  const { dispatchOrders } = useOpsStore((state) => ({
    dispatchOrders: state.dispatchOrders,
  }));

  return useQuery({
    queryKey: queryKeys.dispatch.orders(params),
    queryFn: async () => {
      try {
        const result = await getDispatchOrders(params);
        return result.data.items;
      } catch (error) {
        return mockDispatchOrders;
      }
    },
    initialData: dispatchOrders.length > 0 ? dispatchOrders : undefined,
  });
};

export const useWarehouses = (): UseQueryResult<Warehouse[], Error> => {
  const { warehouses } = useOpsStore((state) => ({
    warehouses: state.warehouses,
  }));

  return useQuery({
    queryKey: queryKeys.dispatch.warehouses(),
    queryFn: async () => {
      try {
        const result = await getWarehouses();
        return result.data;
      } catch (error) {
        return mockWarehouses;
      }
    },
    initialData: warehouses.length > 0 ? warehouses : undefined,
  });
};

export const useCarriers = (): UseQueryResult<Carrier[], Error> => {
  const { carriers } = useOpsStore((state) => ({
    carriers: state.carriers,
  }));

  return useQuery({
    queryKey: queryKeys.dispatch.carriers(),
    queryFn: async () => {
      try {
        const result = await getCarriers();
        return result.data;
      } catch (error) {
        return mockCarriers;
      }
    },
    initialData: carriers.length > 0 ? carriers : undefined,
  });
};

type UseDispatchDataOptions = {
  params?: DispatchOrderListParams;
};

export const useDispatchData = (options?: UseDispatchDataOptions) => {
  const { params } = options || {};

  const ordersQuery = useDispatchOrders(params);
  const warehousesQuery = useWarehouses();
  const carriersQuery = useCarriers();

  const isLoading = ordersQuery.isLoading || warehousesQuery.isLoading || carriersQuery.isLoading;
  const isError = ordersQuery.isError || warehousesQuery.isError || carriersQuery.isError;

  const refetchAll = () => {
    ordersQuery.refetch();
    warehousesQuery.refetch();
    carriersQuery.refetch();
  };

  return {
    orders: ordersQuery.data || [],
    warehouses: warehousesQuery.data || [],
    carriers: carriersQuery.data || [],
    isLoading,
    isError,
    refetch: refetchAll,
    ordersQuery,
    warehousesQuery,
    carriersQuery,
  };
};

type ReassignMutationVariables = {
  orderId: string;
  newCarrierId: string;
  newCarrierName: string;
  remark?: string;
};

export const useReassignDispatchOrder = (): UseMutationResult<
  DispatchOrder,
  Error,
  ReassignMutationVariables
> => {
  const queryClient = useQueryClient();
  const { updateOrderCarrier, addNotification, addAuditEvent, draggedOrder } = useOpsStore((state) => ({
    updateOrderCarrier: state.updateOrderCarrier,
    addNotification: state.addNotification,
    addAuditEvent: state.addAuditEvent,
    draggedOrder: state.draggedOrder,
  }));

  return useMutation({
    mutationFn: async (variables: ReassignMutationVariables) => {
      const params: ReassignDispatchParams = {
        orderId: variables.orderId,
        newCarrierId: variables.newCarrierId,
        newCarrierName: variables.newCarrierName,
        remark: variables.remark,
      };

      try {
        const result = await reassignDispatchOrder(params);
        return result.data;
      } catch (error) {
        updateOrderCarrier(variables.orderId, variables.newCarrierId, variables.newCarrierName);
        return {} as DispatchOrder;
      }
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.dispatch.orders() });

      addNotification(createReassignSuccessNotification(variables.newCarrierName));

      if (draggedOrder) {
        const auditEvent = createReassignAuditEvent(
          draggedOrder,
          variables.newCarrierId,
          variables.newCarrierName
        );
        addAuditEvent(auditEvent);
      }
    },
    onError: (error) => {
      addNotification(createReassignErrorNotification(error));
    },
  });
};

type GroupedOrdersResult = {
  groupedOrders: Record<string, DispatchOrder[]>;
  getGroupName: (groupId: string) => string;
  filteredOrders: DispatchOrder[];
};

export const useGroupedOrders = (
  orders: DispatchOrder[],
  groupBy: GroupByType,
  warehouses: Warehouse[],
  carriers: Carrier[],
  searchQuery?: string
): GroupedOrdersResult => {
  const filteredOrders = React.useMemo(() => {
    if (!searchQuery) return orders;
    const query = searchQuery.toLowerCase();
    return orders.filter((order) => {
      return (
        order.orderNo.toLowerCase().includes(query) ||
        order.origin.toLowerCase().includes(query) ||
        order.destination.toLowerCase().includes(query) ||
        (order.carrierName && order.carrierName.toLowerCase().includes(query)) ||
        order.warehouseName.toLowerCase().includes(query)
      );
    });
  }, [orders, searchQuery]);

  const groupedOrders = React.useMemo(() => {
    const groups: Record<string, DispatchOrder[]> = {};

    if (groupBy === 'carrier') {
      carriers.forEach((carrier) => {
        groups[carrier.id] = filteredOrders.filter((order) => order.carrierId === carrier.id);
      });
      groups['unassigned'] = filteredOrders.filter((order) => !order.carrierId);
    } else {
      warehouses.forEach((warehouse) => {
        groups[warehouse.id] = filteredOrders.filter((order) => order.warehouseId === warehouse.id);
      });
    }

    return groups;
  }, [groupBy, filteredOrders, carriers, warehouses]);

  const getGroupName = React.useCallback(
    (groupId: string): string => {
      if (groupBy === 'carrier') {
        if (groupId === 'unassigned') return '未分配';
        const carrier = carriers.find((c) => c.id === groupId);
        return carrier?.name || groupId;
      } else {
        const warehouse = warehouses.find((w) => w.id === groupId);
        return warehouse?.name || groupId;
      }
    },
    [groupBy, carriers, warehouses]
  );

  return {
    groupedOrders,
    getGroupName,
    filteredOrders,
  };
};
