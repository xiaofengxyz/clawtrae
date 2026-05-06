import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FilterBar } from './FilterBar';
import { useOpsStore } from '../state/useOpsStore';
import { mockData } from '../api/client';

// Mock useOpsStore
vi.mock('../state/useOpsStore', () => ({
  useOpsStore: vi.fn(),
}));

describe('FilterBar', () => {
  const mockSetFilter = vi.fn();
  const mockSetSelectedWarehouse = vi.fn();
  const mockSetNotification = vi.fn();
  const mockResetAllEta = vi.fn();
  const mockSetRoutes = vi.fn();
  const mockSetIsLoading = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    (useOpsStore as any).mockReturnValue({
      filters: {},
      setFilter: mockSetFilter,
      warehouses: mockData.warehouses,
      selectedWarehouse: null,
      setSelectedWarehouse: mockSetSelectedWarehouse,
      setNotification: mockSetNotification,
      resetAllEta: mockResetAllEta,
      setRoutes: mockSetRoutes,
      setIsLoading: mockSetIsLoading,
    });
  });

  it('应该渲染所有筛选控件', () => {
    render(<FilterBar />);
    expect(screen.getByText('路由规划工作台')).toBeInTheDocument();
    expect(screen.getByLabelText('仓库:')).toBeInTheDocument();
    expect(screen.getByLabelText('风险等级:')).toBeInTheDocument();
    expect(screen.getByLabelText('状态:')).toBeInTheDocument();
    expect(screen.getByText('刷新')).toBeInTheDocument();
  });

  describe('风险筛选', () => {
    it('应该在选择风险等级时调用 setFilter', () => {
      render(<FilterBar />);
      const riskSelect = screen.getByLabelText('风险等级:');
      fireEvent.change(riskSelect, { target: { value: 'high' } });
      expect(mockSetFilter).toHaveBeenCalledWith('riskLevel', 'high');
    });

    it('应该包含所有风险等级选项', () => {
      render(<FilterBar />);
      const riskSelect = screen.getByLabelText('风险等级:');
      const options = Array.from(riskSelect.querySelectorAll('option')).map(
        (opt) => opt.value
      );
      expect(options).toEqual(['all', 'low', 'medium', 'high', 'critical']);
    });
  });

  describe('仓库筛选', () => {
    it('应该在选择仓库时调用 setSelectedWarehouse', () => {
      render(<FilterBar />);
      const warehouseSelect = screen.getByLabelText('仓库:');
      fireEvent.change(warehouseSelect, { target: { value: 'w1' } });
      expect(mockSetSelectedWarehouse).toHaveBeenCalledWith('w1');
    });
  });

  describe('状态筛选', () => {
    it('应该在选择状态时调用 setFilter', () => {
      render(<FilterBar />);
      const statusSelect = screen.getByLabelText('状态:');
      fireEvent.change(statusSelect, { target: { value: 'locked' } });
      expect(mockSetFilter).toHaveBeenCalledWith('status', 'locked');
    });
  });
});
