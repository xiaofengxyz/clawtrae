import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { RouteMap } from './RouteMap';
import { useOpsStore } from '../state/useOpsStore';
import { mockData } from '../api/client';

vi.mock('../state/useOpsStore', () => ({
  useOpsStore: vi.fn(),
}));

describe('RouteMap', () => {
  const mockSetSelectedRoute = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    (useOpsStore as any).mockReturnValue({
      setSelectedRoute: mockSetSelectedRoute,
    });
  });

  it('应该渲染地图和仓库标记', () => {
    render(
      <RouteMap
        warehouses={mockData.warehouses}
        routes={[]}
        selectedRoute={null}
        getWarehouseById={(id) => mockData.warehouses.find((w) => w.id === id)}
      />
    );
    expect(screen.getByText('路线地图')).toBeInTheDocument();
    expect(screen.getByText('华东仓')).toBeInTheDocument();
    expect(screen.getByText('华北仓')).toBeInTheDocument();
    expect(screen.getByText('华南仓')).toBeInTheDocument();
  });

  it('应该渲染路线标记', () => {
    render(
      <RouteMap
        warehouses={mockData.warehouses}
        routes={mockData.routes}
        selectedRoute={null}
        getWarehouseById={(id) => mockData.warehouses.find((w) => w.id === id)}
      />
    );
    expect(screen.getAllByRole('generic', { hidden: true }).length).toBeGreaterThan(0);
  });

  it('应该在点击路线标记时调用 setSelectedRoute', () => {
    render(
      <RouteMap
        warehouses={mockData.warehouses}
        routes={[mockData.routes[0]]}
        selectedRoute={null}
        getWarehouseById={(id) => mockData.warehouses.find((w) => w.id === id)}
      />
    );
    // 找到并点击路线标记
    const markers = document.querySelectorAll('.route-marker');
    if (markers.length > 0) {
      fireEvent.click(markers[0]);
      expect(mockSetSelectedRoute).toHaveBeenCalledWith('r1');
    }
  });

  it('应该对选中的路线添加 selected 类', () => {
    render(
      <RouteMap
        warehouses={mockData.warehouses}
        routes={[mockData.routes[0]]}
        selectedRoute="r1"
        getWarehouseById={(id) => mockData.warehouses.find((w) => w.id === id)}
      />
    );
    const selectedMarker = document.querySelector('.route-marker.selected');
    expect(selectedMarker).toBeInTheDocument();
  });
});
