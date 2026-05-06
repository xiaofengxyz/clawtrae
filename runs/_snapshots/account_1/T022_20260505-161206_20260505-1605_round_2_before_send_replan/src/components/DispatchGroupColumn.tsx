import React, { useCallback, useState } from 'react';
import { DispatchOrder } from '../types';
import { DispatchOrderCard } from './DispatchOrderCard';
import { Package, Layers, ChevronUp, ChevronDown, TrendingUp, AlertTriangle } from 'lucide-react';

interface DispatchGroupColumnProps {
  groupId: string;
  groupName: string;
  groupType: 'warehouse' | 'carrier';
  orders: DispatchOrder[];
  onSelectOrder?: (order: DispatchOrder) => void;
  onDragStart?: (e: React.DragEvent, order: DispatchOrder) => void;
  onDrop?: (e: React.DragEvent, targetGroupId: string) => void;
  isDragOver?: boolean;
  isSourceGroup?: boolean;
}

const getOverdueCount = (orders: DispatchOrder[]): number => {
  const now = new Date();
  return orders.filter((order) => {
    if (order.status === 'delivered' || order.status === 'cancelled') {
      return false;
    }
    const estimatedArrival = new Date(order.estimatedArrivalTime);
    return estimatedArrival < now;
  }).length;
};

const getHighPriorityCount = (orders: DispatchOrder[]): number => {
  return orders.filter((order) => order.priority === 'high' || order.priority === 'urgent').length;
};

export const DispatchGroupColumn: React.FC<DispatchGroupColumnProps> = ({
  groupId,
  groupName,
  groupType,
  orders,
  onSelectOrder,
  onDragStart,
  onDrop,
  isDragOver = false,
  isSourceGroup = false,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isDragOverLocal, setIsDragOverLocal] = useState(false);

  const overdueCount = getOverdueCount(orders);
  const highPriorityCount = getHighPriorityCount(orders);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setIsDragOverLocal(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOverLocal(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragOverLocal(false);
      onDrop?.(e, groupId);
    },
    [groupId, onDrop]
  );

  const toggleCollapse = () => {
    setIsCollapsed(!isCollapsed);
  };

  return (
    <div
      className={`
        flex flex-col h-full min-w-[320px] max-w-[360px] rounded-lg border transition-all duration-200
        ${isDragOverLocal || isDragOver ? 'border-blue-400 bg-blue-50 shadow-lg' : 'border-gray-200 bg-gray-50'}
        ${isSourceGroup ? 'opacity-70' : 'opacity-100'}
      `}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div
        className={`
          flex items-center justify-between p-3 border-b cursor-pointer
          ${isDragOverLocal || isDragOver ? 'bg-blue-100 border-blue-300' : 'bg-white border-gray-200'}
        `}
        onClick={toggleCollapse}
      >
        <div className="flex items-center gap-2">
          {groupType === 'warehouse' ? (
            <Layers size={18} className="text-gray-600" />
          ) : (
            <Package size={18} className="text-gray-600" />
          )}
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-sm text-gray-900 truncate" title={groupName}>
              {groupName}
            </h3>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-xs text-gray-500">
                {orders.length} 个调度单
              </span>
              {overdueCount > 0 && (
                <span className="flex items-center gap-1 text-xs text-red-600 font-medium">
                  <AlertTriangle size={12} />
                  {overdueCount} 超时
                </span>
              )}
              {highPriorityCount > 0 && (
                <span className="flex items-center gap-1 text-xs text-orange-600 font-medium">
                  <TrendingUp size={12} />
                  {highPriorityCount} 高优先级
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {isCollapsed ? (
            <ChevronDown size={16} className="text-gray-400" />
          ) : (
            <ChevronUp size={16} className="text-gray-400" />
          )}
        </div>
      </div>

      {!isCollapsed && (
        <div
          className={`
            flex-1 overflow-y-auto p-2 min-h-[200px]
            ${isDragOverLocal || isDragOver ? 'bg-blue-50' : ''}
          `}
        >
          {orders.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full py-8 text-gray-400">
              <Package size={32} className="mb-2 opacity-50" />
              <p className="text-sm">暂无调度单</p>
              {isDragOverLocal && (
                <p className="text-xs text-blue-500 mt-1">拖拽调度单到此处</p>
              )}
            </div>
          ) : (
            <div className="space-y-1">
              {orders.map((order) => (
                <DispatchOrderCard
                  key={order.id}
                  order={order}
                  onSelect={onSelectOrder}
                  onDragStart={(e) => onDragStart?.(e, order)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {isCollapsed && (
        <div className="flex-1 flex items-center justify-center p-4 text-gray-400">
          <p className="text-sm">已折叠，点击展开查看调度单</p>
        </div>
      )}

      <div
        className={`
          p-2 border-t text-center
          ${isDragOverLocal || isDragOver ? 'bg-blue-100 border-blue-300' : 'bg-white border-gray-200'}
        `}
      >
        {isDragOverLocal && (
          <p className="text-xs text-blue-600 font-medium">
            释放鼠标以改派调度单
          </p>
        )}
        {!isDragOverLocal && (
          <p className="text-xs text-gray-400">
            拖拽调度单进行改派
          </p>
        )}
      </div>
    </div>
  );
};
