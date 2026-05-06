import React from 'react';
import { DispatchOrder, DispatchOrderStatus, DispatchOrderPriority } from '../types';
import { Package, Clock, AlertTriangle, MapPin, User } from 'lucide-react';

interface DispatchOrderCardProps {
  order: DispatchOrder;
  onSelect?: (order: DispatchOrder) => void;
  isDragging?: boolean;
  onDragStart?: (e: React.DragEvent, order: DispatchOrder) => void;
}

const statusConfig: Record<DispatchOrderStatus, { label: string; color: string; bgColor: string }> = {
  pending: { label: '待分配', color: 'text-gray-700', bgColor: 'bg-gray-100' },
  assigned: { label: '已分配', color: 'text-blue-700', bgColor: 'bg-blue-50' },
  in_transit: { label: '运输中', color: 'text-purple-700', bgColor: 'bg-purple-50' },
  delivered: { label: '已送达', color: 'text-green-700', bgColor: 'bg-green-50' },
  cancelled: { label: '已取消', color: 'text-red-700', bgColor: 'bg-red-50' },
  exception: { label: '异常', color: 'text-orange-700', bgColor: 'bg-orange-50' },
};

const priorityConfig: Record<DispatchOrderPriority, { label: string; color: string; bgColor: string }> = {
  low: { label: '低', color: 'text-gray-600', bgColor: 'bg-gray-100' },
  medium: { label: '中', color: 'text-blue-600', bgColor: 'bg-blue-100' },
  high: { label: '高', color: 'text-orange-600', bgColor: 'bg-orange-100' },
  urgent: { label: '紧急', color: 'text-red-600', bgColor: 'bg-red-100' },
};

const formatDateTime = (dateString: string): string => {
  const date = new Date(dateString);
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatDate = (dateString: string): string => {
  const date = new Date(dateString);
  return date.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
};

const isOverdue = (order: DispatchOrder): boolean => {
  if (order.status === 'delivered' || order.status === 'cancelled') {
    return false;
  }
  const now = new Date();
  const estimatedArrival = new Date(order.estimatedArrivalTime);
  return estimatedArrival < now;
};

const getOverdueDays = (order: DispatchOrder): number => {
  const now = new Date();
  const estimatedArrival = new Date(order.estimatedArrivalTime);
  const diffMs = now.getTime() - estimatedArrival.getTime();
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
};

export const DispatchOrderCard: React.FC<DispatchOrderCardProps> = ({
  order,
  onSelect,
  isDragging = false,
  onDragStart,
}) => {
  const overdue = isOverdue(order);
  const overdueDays = overdue ? getOverdueDays(order) : 0;

  const status = statusConfig[order.status];
  const priority = priorityConfig[order.priority];

  const handleClick = () => {
    onSelect?.(order);
  };

  const handleDragStart = (e: React.DragEvent) => {
    e.dataTransfer.effectAllowed = 'move';
    onDragStart?.(e, order);
  };

  return (
    <div
      onClick={handleClick}
      draggable
      onDragStart={handleDragStart}
      className={`
        relative p-3 mb-2 bg-white rounded-lg border cursor-pointer transition-all duration-200
        ${overdue ? 'border-red-300 shadow-md shadow-red-100' : 'border-gray-200 shadow-sm'}
        ${isDragging ? 'opacity-50' : 'opacity-100'}
        hover:shadow-md hover:border-blue-300
        ${overdue ? 'hover:border-red-400' : ''}
      `}
    >
      {overdue && (
        <div className="absolute top-0 right-0 px-2 py-1 bg-red-500 text-white text-xs font-bold rounded-tr-lg rounded-bl-lg flex items-center gap-1">
          <AlertTriangle size={12} />
          超时 {overdueDays} 天
        </div>
      )}

      <div className="flex justify-between items-start mb-2">
        <div className="flex items-center gap-2">
          <Package size={16} className="text-gray-500" />
          <span className="font-medium text-sm text-gray-900 truncate max-w-[120px]" title={order.orderNo}>
            {order.orderNo}
          </span>
        </div>
        <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${status.bgColor} ${status.color}`}>
          {status.label}
        </span>
      </div>

      <div className="flex items-center gap-2 mb-2">
        <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${priority.bgColor} ${priority.color}`}>
          {priority.label}优先级
        </span>
      </div>

      <div className="space-y-1.5 text-xs text-gray-600">
        <div className="flex items-start gap-1">
          <MapPin size={12} className="mt-0.5 flex-shrink-0 text-gray-400" />
          <div className="flex-1 min-w-0">
            <div className="truncate" title={order.origin}>{order.origin}</div>
            <div className="text-gray-400">→</div>
            <div className="truncate" title={order.destination}>{order.destination}</div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <Clock size={12} className="flex-shrink-0 text-gray-400" />
          <span className="truncate" title={`预计到达: ${formatDateTime(order.estimatedArrivalTime)}`}>
            预计到达: {formatDate(order.estimatedArrivalTime)}
          </span>
        </div>

        {order.carrierName && (
          <div className="flex items-center gap-1">
            <User size={12} className="flex-shrink-0 text-gray-400" />
            <span className="truncate" title={`承运商: ${order.carrierName}`}>
              承运商: {order.carrierName}
            </span>
          </div>
        )}

        <div className="flex items-center gap-2 text-gray-500">
          <span>{order.items.length} 个商品</span>
          <span>•</span>
          <span>{order.totalWeight} kg</span>
          <span>•</span>
          <span>{order.totalVolume} m³</span>
        </div>
      </div>

      {order.remark && (
        <div className="mt-2 pt-2 border-t border-gray-100">
          <p className="text-xs text-gray-500 truncate" title={order.remark}>
            备注: {order.remark}
          </p>
        </div>
      )}
    </div>
  );
};
