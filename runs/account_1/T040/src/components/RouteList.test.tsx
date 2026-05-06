import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { RouteList } from './RouteList';
import { useOpsStore } from '../state/useOpsStore';
import { mockData } from '../api/client';

vi.mock('../state/useOpsStore', () => ({
  useOpsStore: vi.fn(),
}));

describe('RouteList', () => {
  const mockSetSelectedRoute = vi.fn();
  const mockLockRoute = vi.fn().mockResolvedValue(undefined);
  const mockUnlockRoute = vi.fn().mockResolvedValue(undefined);
  const mockUpdateRouteEta = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    vi.clearAllMocks();
    (useOpsStore as any).mockReturnValue({
      setSelectedRoute: mockSetSelectedRoute,
      lockRoute: mockLockRoute,
      unlockRoute: mockUnlockRoute,
      updateRouteEta: mockUpdateRouteEta,
      pendingOperations: new Set(),
    });
  });

  const getWarehouseById = (id: string) =>
    mockData.warehouses.find((w) => w.id === id);
  const getCarrierById = (id: string) =>
    mockData.carriers.find((c) => c.id === id);

  it('应该渲染路线列表', () => {
    render(
      <RouteList
        routes={mockData.routes}
        selectedRoute={null}
        getWarehouseById={getWarehouseById}
        getCarrierById={getCarrierById}
      />
    );
    expect(screen.getByText('路线列表')).toBeInTheDocument();
    expect(screen.getByText('4 条路线')).toBeInTheDocument();
  });

  it('应该在点击路线卡片时调用 setSelectedRoute', () => {
    render(
      <RouteList
        routes={[mockData.routes[0]]}
        selectedRoute={null}
        getWarehouseById={getWarehouseById}
        getCarrierById={getCarrierById}
      />
    );
    const routeCard = screen.getByText('华东仓').closest('.route-card');
    if (routeCard) {
      fireEvent.click(routeCard);
      expect(mockSetSelectedRoute).toHaveBeenCalledWith('r1');
    }
  });

  it('应该对选中的路线添加 selected 类', () => {
    render(
      <RouteList
        routes={[mockData.routes[0]]}
        selectedRoute="r1"
        getWarehouseById={getWarehouseById}
        getCarrierById={getCarrierById}
      />
    );
    const selectedCard = document.querySelector('.route-card.selected');
    expect(selectedCard).toBeInTheDocument();
  });

  it('应该显示风险等级徽章', () => {
    render(
      <RouteList
        routes={[mockData.routes[0]]}
        selectedRoute={null}
        getWarehouseById={getWarehouseById}
        getCarrierById={getCarrierById}
      />
    );
    expect(screen.getByText('中风险')).toBeInTheDocument();
  });

  it('应该显示锁定按钮', () => {
    render(
      <RouteList
        routes={[mockData.routes[0]]}
        selectedRoute={null}
        getWarehouseById={getWarehouseById}
        getCarrierById={getCarrierById}
      />
    );
    expect(screen.getByText('锁定')).toBeInTheDocument();
  });

  it('应该显示解锁按钮', () => {
    render(
      <RouteList
        routes={[mockData.routes[3]]} // 这个是已锁定的
        selectedRoute={null}
        getWarehouseById={getWarehouseById}
        getCarrierById={getCarrierById}
      />
    );
    expect(screen.getByText('解锁')).toBeInTheDocument();
  });
});
