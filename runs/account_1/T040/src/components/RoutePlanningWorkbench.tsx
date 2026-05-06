import React, { useEffect } from 'react';
import { useOpsStore, Route, Warehouse, Carrier } from '../state/useOpsStore';
import { mockData } from '../api/client';
import { RouteMap } from './RouteMap';
import { RouteList } from './RouteList';
import { FilterBar } from './FilterBar';
import { Notification } from './Notification';

export const RoutePlanningWorkbench: React.FC = () => {
  const {
    warehouses,
    carriers,
    routes,
    selectedRoute,
    filters,
    isLoading,
    notification,
    selectedWarehouse,
    setWarehouses,
    setCarriers,
    setRoutes,
    setIsLoading,
    setNotification,
  } = useOpsStore();

  useEffect(() => {
    const loadData = async () => {
      setIsLoading(true);
      try {
        await new Promise(resolve => setTimeout(resolve, 500));
        setWarehouses(mockData.warehouses);
        setCarriers(mockData.carriers);
        setRoutes(mockData.routes);
        setNotification({ message: '数据加载成功', type: 'success' });
      } catch (error) {
        setNotification({ message: '数据加载失败', type: 'error' });
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, [setWarehouses, setCarriers, setRoutes, setIsLoading, setNotification]);

  const getWarehouseById = (id: string): Warehouse | undefined =>
    warehouses.find(w => w.id === id);

  const getCarrierById = (id: string): Carrier | undefined =>
    carriers.find(c => c.id === id);

  const getFilteredRoutes = (): Route[] => {
    return routes.filter(route => {
      const riskFilter = filters.riskLevel || 'all';
      const statusFilter = filters.status || 'all';
      
      const riskMatch = riskFilter === 'all' || route.riskLevel === riskFilter;
      const statusMatch = statusFilter === 'all' || route.status === statusFilter;
      const warehouseMatch = !selectedWarehouse || route.warehouseId === selectedWarehouse;
      
      return riskMatch && statusMatch && warehouseMatch;
    });
  };

  if (isLoading) {
    return (
      <div className="workbench loading">
        <div className="spinner">加载中...</div>
      </div>
    );
  }

  return (
    <div className="workbench">
      <Notification />
      <FilterBar />
      <div className="workbench-content">
        <div className="map-section">
          <RouteMap
            warehouses={warehouses}
            routes={getFilteredRoutes()}
            selectedRoute={selectedRoute}
            getWarehouseById={getWarehouseById}
          />
        </div>
        <div className="list-section">
          <RouteList
            routes={getFilteredRoutes()}
            selectedRoute={selectedRoute}
            getWarehouseById={getWarehouseById}
            getCarrierById={getCarrierById}
          />
        </div>
      </div>
    </div>
  );
};
