import React from 'react';
import { useOpsStore } from '../state/useOpsStore';
import { Filter, RefreshCw } from 'lucide-react';

export const FilterBar: React.FC = () => {
  const { filters, setFilter, setNotification, setRoutes, setIsLoading, warehouses, selectedWarehouse, setSelectedWarehouse, resetAllEta } = useOpsStore();
  const { mockData } = require('../api/client');

  const riskLevels = ['all', 'low', 'medium', 'high', 'critical'];
  const statuses = ['all', 'pending', 'in_transit', 'delayed', 'completed', 'locked'];

  const handleRefresh = async () => {
    setIsLoading(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 300));
      setRoutes(mockData.routes);
      resetAllEta();
      setNotification({ message: '数据已刷新', type: 'success' });
    } catch (error) {
      setNotification({ message: '刷新失败', type: 'error' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleWarehouseChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const warehouseId = e.target.value === 'all' ? null : e.target.value;
    setSelectedWarehouse(warehouseId);
    setNotification({ message: warehouseId ? '已切换仓库' : '显示所有仓库', type: 'info' });
  };

  return (
    <div className="filter-bar">
      <div className="filter-bar-left">
        <div className="filter-title">
          <Filter size={18} />
          <h2>路由规划工作台</h2>
        </div>
      </div>
      <div className="filter-bar-right">
        <div className="filter-group">
          <label>仓库:</label>
          <select
            value={selectedWarehouse || 'all'}
            onChange={handleWarehouseChange}
          >
            <option value="all">全部仓库</option>
            {warehouses.map((warehouse) => (
              <option key={warehouse.id} value={warehouse.id}>
                {warehouse.name}
              </option>
            ))}
          </select>
        </div>
        <div className="filter-group">
          <label>风险等级:</label>
          <select
            value={filters.riskLevel || 'all'}
            onChange={(e) => setFilter('riskLevel', e.target.value)}
          >
            {riskLevels.map((level) => (
              <option key={level} value={level}>
                {level === 'all' ? '全部' :
                 level === 'low' ? '低风险' :
                 level === 'medium' ? '中风险' :
                 level === 'high' ? '高风险' : '严重风险'}
              </option>
            ))}
          </select>
        </div>
        <div className="filter-group">
          <label>状态:</label>
          <select
            value={filters.status || 'all'}
            onChange={(e) => setFilter('status', e.target.value)}
          >
            {statuses.map((status) => (
              <option key={status} value={status}>
                {status === 'all' ? '全部' :
                 status === 'pending' ? '待出发' :
                 status === 'in_transit' ? '运输中' :
                 status === 'delayed' ? '已延误' :
                 status === 'completed' ? '已完成' : '已锁定'}
              </option>
            ))}
          </select>
        </div>
        <button className="refresh-btn" onClick={handleRefresh}>
          <RefreshCw size={16} />
          刷新
        </button>
      </div>
    </div>
  );
};
