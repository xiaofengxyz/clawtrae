import React, { useState } from 'react';
import { Route, Warehouse, Carrier, RiskLevel } from '../state/useOpsStore';
import { useOpsStore } from '../state/useOpsStore';
import { Clock, Lock, Unlock, AlertTriangle, Truck, MapPin, Edit2, Loader2 } from 'lucide-react';

interface RouteListProps {
  routes: Route[];
  selectedRoute: string | null;
  getWarehouseById: (id: string) => Warehouse | undefined;
  getCarrierById: (id: string) => Carrier | undefined;
}

export const RouteList: React.FC<RouteListProps> = ({
  routes,
  selectedRoute,
  getWarehouseById,
  getCarrierById,
}) => {
  const { setSelectedRoute, lockRoute, unlockRoute, updateRouteEta, setNotification, pendingOperations } = useOpsStore();
  const [editingEta, setEditingEta] = useState<string | null>(null);
  const [etaValue, setEtaValue] = useState('');

  const isOperationPending = (operationId: string) => pendingOperations.has(operationId);

  const getRiskColor = (riskLevel: RiskLevel) => {
    switch (riskLevel) {
      case 'low': return 'bg-green-100 text-green-800';
      case 'medium': return 'bg-yellow-100 text-yellow-800';
      case 'high': return 'bg-red-100 text-red-800';
      case 'critical': return 'bg-red-200 text-red-900';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'bg-gray-100 text-gray-800';
      case 'in_transit': return 'bg-blue-100 text-blue-800';
      case 'delayed': return 'bg-red-100 text-red-800';
      case 'completed': return 'bg-green-100 text-green-800';
      case 'locked': return 'bg-purple-100 text-purple-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'pending': return '待出发';
      case 'in_transit': return '运输中';
      case 'delayed': return '已延误';
      case 'completed': return '已完成';
      case 'locked': return '已锁定';
      default: return status;
    }
  };

  const formatEta = (eta: string) => {
    return new Date(eta).toLocaleString('zh-CN');
  };

  const handleLockRoute = async (routeId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await lockRoute(routeId);
    } catch (error) {
      // 错误处理已在 store 中完成
    }
  };

  const handleUnlockRoute = async (routeId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await unlockRoute(routeId);
    } catch (error) {
      // 错误处理已在 store 中完成
    }
  };

  const handleEditEta = (route: Route, e: React.MouseEvent) => {
    e.stopPropagation();
    if (route.locked) return;
    setEditingEta(route.id);
    setEtaValue(route.eta);
  };

  const handleSaveEta = async (routeId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (etaValue) {
      try {
        await updateRouteEta(routeId, etaValue);
      } catch (error) {
        // 错误处理已在 store 中完成
      }
    }
    setEditingEta(null);
  };

  const handleCancelEta = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingEta(null);
  };

  return (
    <div className="route-list">
      <div className="list-header">
        <h3>路线列表</h3>
        <span className="route-count">{routes.length} 条路线</span>
      </div>
      <div className="list-container">
        {routes.map((route) => {
          const warehouse = getWarehouseById(route.warehouseId);
          const carrier = getCarrierById(route.carrierId);
          const isSelected = selectedRoute === route.id;

          return (
            <div
              key={route.id}
              className={`route-card ${isSelected ? 'selected' : ''}`}
              onClick={() => setSelectedRoute(route.id)}
            >
              <div className="route-header">
                <div className="route-title">
                  <Truck size={16} className="route-icon" />
                  <span>{warehouse?.name || '未知仓库'}</span>
                </div>
                <div className="route-badges">
                  <span className={`status-badge ${getStatusColor(route.status)}`}>
                    {getStatusText(route.status)}
                  </span>
                  <span className={`risk-badge ${getRiskColor(route.riskLevel)}`}>
                    {route.riskLevel === 'low' ? '低风险' :
                     route.riskLevel === 'medium' ? '中风险' :
                     route.riskLevel === 'high' ? '高风险' : '严重风险'}
                  </span>
                </div>
              </div>

              <div className="route-details">
                <div className="detail-item">
                  <MapPin size={14} />
                  <span>{warehouse?.address || '未知地址'}</span>
                </div>
                <div className="detail-item">
                  <Truck size={14} />
                  <span>{carrier?.name || '未知承运商'} - {carrier?.vehicleType || ''}</span>
                </div>
                <div className="detail-item">
                  <Clock size={14} />
                  {editingEta === route.id ? (
                    <div className="eta-edit">
                      <input
                        type="datetime-local"
                        value={etaValue.slice(0, 16)}
                        onChange={(e) => setEtaValue(e.target.value + ':00Z')}
                        onClick={(e) => e.stopPropagation()}
                        disabled={isOperationPending(`eta-${route.id}`)}
                      />
                      <button 
                        onClick={(e) => handleSaveEta(route.id, e)}
                        disabled={isOperationPending(`eta-${route.id}`)}
                      >
                        {isOperationPending(`eta-${route.id}`) ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : '保存'}
                      </button>
                      <button 
                        onClick={handleCancelEta}
                        disabled={isOperationPending(`eta-${route.id}`)}
                      >
                        取消
                      </button>
                    </div>
                  ) : (
                    <div className="eta-display">
                      <span className={route.eta !== route.originalEta ? 'delayed' : ''}>
                        预计到达: {formatEta(route.eta)}
                        {isOperationPending(`eta-${route.id}`) && ' (更新中...)'}
                      </span>
                      <button
                        className="edit-btn"
                        onClick={(e) => handleEditEta(route, e)}
                        disabled={route.locked || isOperationPending(`eta-${route.id}`)}
                      >
                        <Edit2 size={14} />
                      </button>
                    </div>
                  )}
                </div>
                {route.riskLevel !== 'low' && (
                  <div className="detail-item risk-description">
                    <AlertTriangle size={14} />
                    <span>{route.riskDescription}</span>
                  </div>
                )}
              </div>

              <div className="route-actions">
                <span className="distance">距离: {route.distance} km</span>
                {route.locked ? (
                  <button
                    className="action-btn unlock"
                    onClick={(e) => handleUnlockRoute(route.id, e)}
                    disabled={isOperationPending(`unlock-${route.id}`)}
                  >
                    {isOperationPending(`unlock-${route.id}`) ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Unlock size={14} />
                    )}
                    解锁
                  </button>
                ) : (
                  <button
                    className="action-btn lock"
                    onClick={(e) => handleLockRoute(route.id, e)}
                    disabled={isOperationPending(`lock-${route.id}`)}
                  >
                    {isOperationPending(`lock-${route.id}`) ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Lock size={14} />
                    )}
                    锁定
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
