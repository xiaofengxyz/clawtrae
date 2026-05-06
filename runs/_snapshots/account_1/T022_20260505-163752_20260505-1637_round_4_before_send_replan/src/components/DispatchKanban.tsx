import React, { useEffect, useCallback, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DispatchOrder, GroupByType, Carrier, Warehouse } from '../types';
import { DispatchGroupColumn } from './DispatchGroupColumn';
import { useOpsStore } from '../state/useOpsStore';
import { getDispatchOrders, getWarehouses, getCarriers, reassignDispatchOrder, mockWarehouses, mockCarriers, mockDispatchOrders } from '../api/dispatch';
import { Search, RefreshCw, Filter, Layers, Package, Bell, X, Check, AlertCircle, Info } from 'lucide-react';

export const DispatchKanban: React.FC = () => {
  const queryClient = useQueryClient();
  const [searchInput, setSearchInput] = useState('');
  const [showNotifications, setShowNotifications] = useState(false);

  const {
    groupBy,
    searchQuery,
    setGroupBy,
    setSearchQuery,
    setSelectedOrder,
    startDrag,
    endDrag,
    draggedOrder,
    dragSourceGroupId,
    updateOrderCarrier,
    addNotification,
    removeNotification,
    markNotificationAsRead,
    notifications,
    addAuditEvent,
    initializeMockData,
    dispatchOrders,
    warehouses,
    carriers,
  } = useOpsStore((state) => ({
    groupBy: state.groupBy,
    searchQuery: state.searchQuery,
    setGroupBy: state.setGroupBy,
    setSearchQuery: state.setSearchQuery,
    setSelectedOrder: state.setSelectedOrder,
    startDrag: state.startDrag,
    endDrag: state.endDrag,
    draggedOrder: state.draggedOrder,
    dragSourceGroupId: state.dragSourceGroupId,
    updateOrderCarrier: state.updateOrderCarrier,
    addNotification: state.addNotification,
    removeNotification: state.removeNotification,
    markNotificationAsRead: state.markNotificationAsRead,
    notifications: state.notifications,
    addAuditEvent: state.addAuditEvent,
    initializeMockData: state.initializeMockData,
    dispatchOrders: state.dispatchOrders,
    warehouses: state.warehouses,
    carriers: state.carriers,
  }));

  useEffect(() => {
    initializeMockData();
  }, [initializeMockData]);

  const { data: ordersData, isLoading: ordersLoading, refetch: refetchOrders } = useQuery({
    queryKey: ['dispatchOrders'],
    queryFn: async () => {
      try {
        return await getDispatchOrders({ pageSize: 100 });
      } catch (error) {
        return { data: { items: mockDispatchOrders, total: mockDispatchOrders.length, page: 1, pageSize: 100 }, requestId: 'mock' };
      }
    },
    initialData: { data: { items: dispatchOrders, total: dispatchOrders.length, page: 1, pageSize: 100 }, requestId: 'initial' },
  });

  const { data: warehousesData, refetch: refetchWarehouses } = useQuery({
    queryKey: ['warehouses'],
    queryFn: async () => {
      try {
        return await getWarehouses();
      } catch (error) {
        return { data: mockWarehouses, requestId: 'mock' };
      }
    },
    initialData: { data: warehouses, requestId: 'initial' },
  });

  const { data: carriersData, refetch: refetchCarriers } = useQuery({
    queryKey: ['carriers'],
    queryFn: async () => {
      try {
        return await getCarriers();
      } catch (error) {
        return { data: mockCarriers, requestId: 'mock' };
      }
    },
    initialData: { data: carriers, requestId: 'initial' },
  });

  const reassignMutation = useMutation({
    mutationFn: async ({ orderId, newCarrierId, newCarrierName }: { orderId: string; newCarrierId: string; newCarrierName: string }) => {
      try {
        return await reassignDispatchOrder({
          orderId,
          newCarrierId,
          newCarrierName,
        });
      } catch (error) {
        updateOrderCarrier(orderId, newCarrierId, newCarrierName);
        return { data: {} as DispatchOrder, requestId: 'mock' };
      }
    },
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['dispatchOrders'] });
      
      addNotification({
        type: 'success',
        title: '改派成功',
        message: `调度单已成功改派给 ${variables.newCarrierName}`,
      });

      addAuditEvent({
        entityType: 'dispatch_order',
        entityId: variables.orderId,
        action: 'reassign',
        description: `改派调度单从 ${draggedOrder?.carrierName || '未分配'} 到 ${variables.newCarrierName}`,
        operator: '当前用户',
        operatorId: 'current-user',
        timestamp: new Date().toISOString(),
        details: {
          fromCarrierId: draggedOrder?.carrierId,
          fromCarrierName: draggedOrder?.carrierName,
          toCarrierId: variables.newCarrierId,
          toCarrierName: variables.newCarrierName,
          orderNo: draggedOrder?.orderNo,
        },
        ipAddress: '127.0.0.1',
      });
    },
    onError: (error) => {
      addNotification({
        type: 'error',
        title: '改派失败',
        message: error instanceof Error ? error.message : '未知错误',
      });
    },
  });

  const handleSearch = useCallback(() => {
    setSearchQuery(searchInput.trim());
  }, [searchInput, setSearchQuery]);

  const handleKeyPress = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        handleSearch();
      }
    },
    [handleSearch]
  );

  const handleRefresh = useCallback(() => {
    refetchOrders();
    refetchWarehouses();
    refetchCarriers();
    addNotification({
      type: 'info',
      title: '数据刷新',
      message: '正在刷新调度单数据...',
    });
  }, [refetchOrders, refetchWarehouses, refetchCarriers, addNotification]);

  const handleDragStart = useCallback(
    (e: React.DragEvent, order: DispatchOrder) => {
      const sourceGroupId = groupBy === 'carrier' ? (order.carrierId || 'unassigned') : order.warehouseId;
      startDrag(order, sourceGroupId);
      e.dataTransfer.setData('text/plain', JSON.stringify({ orderId: order.id, sourceGroupId }));
    },
    [groupBy, startDrag]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent, targetGroupId: string) => {
      e.preventDefault();
      
      if (!draggedOrder) {
        endDrag();
        return;
      }

      if (targetGroupId === dragSourceGroupId) {
        addNotification({
          type: 'warning',
          title: '无需改派',
          message: '调度单已在当前分组中',
        });
        endDrag();
        return;
      }

      if (groupBy === 'carrier') {
        const targetCarrier = carriersData?.data.find((c) => c.id === targetGroupId);
        if (targetCarrier) {
          reassignMutation.mutate({
            orderId: draggedOrder.id,
            newCarrierId: targetCarrier.id,
            newCarrierName: targetCarrier.name,
          });
        }
      } else {
        addNotification({
          type: 'info',
          title: '提示',
          message: '按仓库分组时暂不支持拖拽改派，请切换到按承运商分组',
        });
      }

      endDrag();
    },
    [draggedOrder, dragSourceGroupId, groupBy, carriersData, reassignMutation, addNotification, endDrag]
  );

  const handleSelectOrder = useCallback(
    (order: DispatchOrder) => {
      setSelectedOrder(order);
      addNotification({
        type: 'info',
        title: '查看调度单',
        message: `正在查看调度单 ${order.orderNo}`,
      });
    },
    [setSelectedOrder, addNotification]
  );

  const filteredOrders = (ordersData?.data.items || dispatchOrders).filter((order) => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      order.orderNo.toLowerCase().includes(query) ||
      order.origin.toLowerCase().includes(query) ||
      order.destination.toLowerCase().includes(query) ||
      (order.carrierName && order.carrierName.toLowerCase().includes(query)) ||
      order.warehouseName.toLowerCase().includes(query)
    );
  });

  const groupedOrders = React.useMemo(() => {
    const groups: Record<string, DispatchOrder[]> = {};

    if (groupBy === 'carrier') {
      const allCarriers = carriersData?.data || carriers;
      allCarriers.forEach((carrier) => {
        groups[carrier.id] = filteredOrders.filter((order) => order.carrierId === carrier.id);
      });
      groups['unassigned'] = filteredOrders.filter((order) => !order.carrierId);
    } else {
      const allWarehouses = warehousesData?.data || warehouses;
      allWarehouses.forEach((warehouse) => {
        groups[warehouse.id] = filteredOrders.filter((order) => order.warehouseId === warehouse.id);
      });
    }

    return groups;
  }, [groupBy, filteredOrders, carriersData, warehousesData, carriers, warehouses]);

  const getGroupName = (groupId: string): string => {
    if (groupBy === 'carrier') {
      if (groupId === 'unassigned') return '未分配';
      const carrier = (carriersData?.data || carriers).find((c) => c.id === groupId);
      return carrier?.name || groupId;
    } else {
      const warehouse = (warehousesData?.data || warehouses).find((w) => w.id === groupId);
      return warehouse?.name || groupId;
    }
  };

  const unreadNotifications = notifications.filter((n) => !n.read).length;

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'success':
        return <Check size={16} className="text-green-500" />;
      case 'error':
        return <AlertCircle size={16} className="text-red-500" />;
      case 'warning':
        return <AlertCircle size={16} className="text-orange-500" />;
      default:
        return <Info size={16} className="text-blue-500" />;
    }
  };

  return (
    <div className="flex flex-col h-full bg-gray-100">
      <header className="bg-white border-b border-gray-200 shadow-sm">
        <div className="flex items-center justify-between px-6 py-4">
          <div className="flex items-center gap-4">
            <h1 className="text-xl font-bold text-gray-900">调度单看板</h1>
            <div className="flex items-center gap-2 bg-gray-100 rounded-lg p-1">
              <button
                onClick={() => setGroupBy('carrier')}
                className={`
                  flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-all
                  ${groupBy === 'carrier' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'}
                `}
              >
                <Package size={16} />
                按承运商
              </button>
              <button
                onClick={() => setGroupBy('warehouse')}
                className={`
                  flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-all
                  ${groupBy === 'warehouse' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'}
                `}
              >
                <Layers size={16} />
                按仓库
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative">
              <input
                type="text"
                placeholder="搜索调度单、起点、终点、承运商..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyPress={handleKeyPress}
                className="w-80 pl-10 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
              <Search size={18} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
            </div>

            <button
              onClick={handleSearch}
              className="px-4 py-2 bg-gray-600 text-white rounded-lg text-sm font-medium hover:bg-gray-700 transition-colors"
            >
              搜索
            </button>

            <button
              onClick={handleRefresh}
              disabled={ordersLoading}
              className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-all"
              title="刷新数据"
            >
              <RefreshCw size={20} className={ordersLoading ? 'animate-spin' : ''} />
            </button>

            <div className="relative">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-all relative"
                title="通知中心"
              >
                <Bell size={20} />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white text-xs font-bold rounded-full flex items-center justify-center">
                    {unreadNotifications}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 top-full mt-2 w-80 bg-white rounded-lg shadow-lg border border-gray-200 z-50">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
                    <h3 className="font-semibold text-sm text-gray-900">通知中心</h3>
                    {notifications.length > 0 && (
                      <button
                        onClick={() => useOpsStore.getState().clearAllNotifications()}
                        className="text-xs text-blue-600 hover:text-blue-800"
                      >
                        清除全部
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-center text-gray-500">
                        <Bell size={24} className="mx-auto mb-2 opacity-50" />
                        <p className="text-sm">暂无通知</p>
                      </div>
                    ) : (
                      notifications.map((notification) => (
                        <div
                          key={notification.id}
                          className={`
                            flex items-start gap-3 px-4 py-3 border-b border-gray-100 hover:bg-gray-50 cursor-pointer
                            ${notification.read ? 'opacity-60' : ''}
                          `}
                          onClick={() => markNotificationAsRead(notification.id)}
                        >
                          <div className="flex-shrink-0 mt-0.5">
                            {getNotificationIcon(notification.type)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-900">{notification.title}</p>
                            <p className="text-xs text-gray-600 mt-0.5 truncate">{notification.message}</p>
                            <p className="text-xs text-gray-400 mt-1">
                              {new Date(notification.timestamp).toLocaleString('zh-CN')}
                            </p>
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              removeNotification(notification.id);
                            }}
                            className="flex-shrink-0 text-gray-400 hover:text-gray-600"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-x-auto p-6">
        {ordersLoading && (
          <div className="flex items-center justify-center h-64">
            <div className="flex flex-col items-center gap-2">
              <RefreshCw size={32} className="text-blue-500 animate-spin" />
              <p className="text-gray-500">加载中...</p>
            </div>
          </div>
        )}

        {!ordersLoading && Object.keys(groupedOrders).length === 0 && (
          <div className="flex flex-col items-center justify-center h-64">
            <Package size={48} className="text-gray-400 mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">暂无调度单</h3>
            <p className="text-gray-500">没有找到符合条件的调度单</p>
          </div>
        )}

        {!ordersLoading && Object.keys(groupedOrders).length > 0 && (
          <div className="flex gap-4 h-full min-w-max">
            {Object.entries(groupedOrders).map(([groupId, orders]) => (
              <DispatchGroupColumn
                key={groupId}
                groupId={groupId}
                groupName={getGroupName(groupId)}
                groupType={groupBy}
                orders={orders}
                onSelectOrder={handleSelectOrder}
                onDragStart={handleDragStart}
                onDrop={handleDrop}
                isSourceGroup={dragSourceGroupId === groupId}
              />
            ))}
          </div>
        )}
      </main>

      <footer className="bg-white border-t border-gray-200 px-6 py-3">
        <div className="flex items-center justify-between text-sm text-gray-500">
          <div className="flex items-center gap-4">
            <span>共 {filteredOrders.length} 个调度单</span>
            <span>
              超时: {filteredOrders.filter((o) => {
                if (o.status === 'delivered' || o.status === 'cancelled') return false;
                return new Date(o.estimatedArrivalTime) < new Date();
              }).length} 个
            </span>
            <span>
              高优先级: {filteredOrders.filter((o) => o.priority === 'high' || o.priority === 'urgent').length} 个
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span>当前分组: {groupBy === 'carrier' ? '按承运商' : '按仓库'}</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
