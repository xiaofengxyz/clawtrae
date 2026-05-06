import React from 'react';
import { Route, Warehouse } from '../state/useOpsStore';
import { useOpsStore } from '../state/useOpsStore';
import { MapPin, Truck, AlertTriangle, Lock } from 'lucide-react';

interface RouteMapProps {
  warehouses: Warehouse[];
  routes: Route[];
  selectedRoute: string | null;
  getWarehouseById: (id: string) => Warehouse | undefined;
}

export const RouteMap: React.FC<RouteMapProps> = ({
  warehouses,
  routes,
  selectedRoute,
  getWarehouseById,
}) => {
  const { setSelectedRoute } = useOpsStore();

  const getRiskColor = (riskLevel: string) => {
    switch (riskLevel) {
      case 'low': return '#10b981';
      case 'medium': return '#f59e0b';
      case 'high': return '#ef4444';
      case 'critical': return '#dc2626';
      default: return '#6b7280';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return '#6b7280';
      case 'in_transit': return '#3b82f6';
      case 'delayed': return '#ef4444';
      case 'completed': return '#10b981';
      case 'locked': return '#8b5cf6';
      default: return '#6b7280';
    }
  };

  return (
    <div className="route-map">
      <div className="map-header">
        <h3>路线地图</h3>
        <div className="map-legend">
          <div className="legend-item">
            <span className="legend-dot" style={{ background: '#3b82f6' }}></span>
            <span>仓库</span>
          </div>
          <div className="legend-item">
            <span className="legend-dot" style={{ background: '#10b981' }}></span>
            <span>低风险</span>
          </div>
          <div className="legend-item">
            <span className="legend-dot" style={{ background: '#f59e0b' }}></span>
            <span>中风险</span>
          </div>
          <div className="legend-item">
            <span className="legend-dot" style={{ background: '#ef4444' }}></span>
            <span>高风险</span>
          </div>
        </div>
      </div>
      <div className="map-container">
        <div className="map-background">
          {warehouses.map((warehouse) => (
            <div
              key={warehouse.id}
              className="warehouse-marker"
              style={{
                left: `${20 + (warehouse.lng - 110) * 5}%`,
                top: `${80 - (warehouse.lat - 20) * 3}%`,
              }}
            >
              <MapPin size={24} color="#3b82f6" />
              <div className="marker-label">{warehouse.name}</div>
            </div>
          ))}
          {routes.map((route) => {
            const warehouse = getWarehouseById(route.warehouseId);
            if (!warehouse) return null;

            const isSelected = selectedRoute === route.id;
            return (
              <div
                key={route.id}
                className={`route-marker ${isSelected ? 'selected' : ''}`}
                style={{
                  left: `${25 + (warehouse.lng - 110) * 5}%`,
                  top: `${75 - (warehouse.lat - 20) * 3}%`,
                  borderColor: getRiskColor(route.riskLevel),
                }}
                onClick={() => setSelectedRoute(route.id)}
              >
                {route.locked ? (
                  <Lock size={20} color={getStatusColor(route.status)} />
                ) : (
                  <Truck size={20} color={getStatusColor(route.status)} />
                )}
                {route.riskLevel !== 'low' && (
                  <div className="risk-badge">
                    <AlertTriangle size={12} color="white" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
