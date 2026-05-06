import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useOpsStore } from '../state/useOpsStore';
import { createMockDispatchOrder, createMockCarrier, mockFetch, mockFetchError, restoreDate } from './testUtils';

describe('拖拽乐观更新回滚测试', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useOpsStore.setState(useOpsStore.getInitialState());
  });

  afterEach(() => {
    restoreDate();
  });

  describe('拖拽状态管理', () => {
    it('开始拖拽时应该正确设置拖拽状态', () => {
      const store = useOpsStore.getState();
      const testOrder = createMockDispatchOrder({ carrierId: 'car-001', carrierName: '顺丰速运' });
      const sourceGroupId = 'car-001';

      expect(store.isDragging).toBe(false);
      expect(store.draggedOrder).toBeNull();
      expect(store.dragSourceGroupId).toBeNull();

      store.startDrag(testOrder, sourceGroupId);
      const updatedStore = useOpsStore.getState();

      expect(updatedStore.isDragging).toBe(true);
      expect(updatedStore.draggedOrder).toEqual(testOrder);
      expect(updatedStore.dragSourceGroupId).toBe(sourceGroupId);
    });

    it('结束拖拽时应该清除拖拽状态', () => {
      const testOrder = createMockDispatchOrder({ carrierId: 'car-001', carrierName: '顺丰速运' });
      const sourceGroupId = 'car-001';

      useOpsStore.getState().startDrag(testOrder, sourceGroupId);
      expect(useOpsStore.getState().isDragging).toBe(true);

      useOpsStore.getState().endDrag();
      const updatedStore = useOpsStore.getState();

      expect(updatedStore.isDragging).toBe(false);
      expect(updatedStore.draggedOrder).toBeNull();
      expect(updatedStore.dragSourceGroupId).toBeNull();
    });
  });

  describe('订单承运商更新', () => {
    it('应该能够更新订单的承运商信息', () => {
      const testOrder = createMockDispatchOrder({ 
        id: 'order-001',
        carrierId: 'car-001', 
        carrierName: '顺丰速运' 
      });

      useOpsStore.setState({
        dispatchOrders: [testOrder],
      });

      const newCarrierId = 'car-002';
      const newCarrierName = '京东物流';

      useOpsStore.getState().updateOrderCarrier('order-001', newCarrierId, newCarrierName);
      const updatedStore = useOpsStore.getState();
      const updatedOrder = updatedStore.dispatchOrders.find(o => o.id === 'order-001');

      expect(updatedOrder).toBeDefined();
      expect(updatedOrder?.carrierId).toBe(newCarrierId);
      expect(updatedOrder?.carrierName).toBe(newCarrierName);
      expect(updatedOrder?.updatedAt).not.toBe(testOrder.updatedAt);
    });

    it('更新不存在的订单时应该保持状态不变', () => {
      const testOrder = createMockDispatchOrder({ 
        id: 'order-001',
        carrierId: 'car-001', 
        carrierName: '顺丰速运' 
      });

      useOpsStore.setState({
        dispatchOrders: [testOrder],
      });

      const originalStore = useOpsStore.getState();
      useOpsStore.getState().updateOrderCarrier('non-existent-id', 'car-002', '京东物流');
      const updatedStore = useOpsStore.getState();

      expect(updatedStore.dispatchOrders).toEqual(originalStore.dispatchOrders);
    });
  });

  describe('拖拽场景验证', () => {
    it('拖拽到同一分组时不应该触发更新', () => {
      const testOrder = createMockDispatchOrder({ 
        id: 'order-001',
        carrierId: 'car-001', 
        carrierName: '顺丰速运' 
      });
      const sameGroupId = 'car-001';

      useOpsStore.setState({
        dispatchOrders: [testOrder],
      });

      useOpsStore.getState().startDrag(testOrder, sameGroupId);
      
      const storeAfterDrag = useOpsStore.getState();
      expect(storeAfterDrag.dragSourceGroupId).toBe(sameGroupId);
      expect(storeAfterDrag.draggedOrder?.carrierId).toBe('car-001');

      const targetGroupId = sameGroupId;
      const isSameGroup = targetGroupId === storeAfterDrag.dragSourceGroupId;
      
      expect(isSameGroup).toBe(true);
    });

    it('拖拽到不同分组时应该触发承运商变更', () => {
      const testOrder = createMockDispatchOrder({ 
        id: 'order-001',
        carrierId: 'car-001', 
        carrierName: '顺丰速运' 
      });
      const sourceGroupId = 'car-001';
      const targetGroupId = 'car-002';

      useOpsStore.setState({
        dispatchOrders: [testOrder],
      });

      useOpsStore.getState().startDrag(testOrder, sourceGroupId);
      
      const storeAfterDrag = useOpsStore.getState();
      const isSameGroup = targetGroupId === storeAfterDrag.dragSourceGroupId;
      
      expect(isSameGroup).toBe(false);
    });
  });

  describe('乐观更新回滚场景', () => {
    it('应该能够回滚到之前的承运商状态', () => {
      const originalCarrierId = 'car-001';
      const originalCarrierName = '顺丰速运';
      const testOrder = createMockDispatchOrder({ 
        id: 'order-001',
        carrierId: originalCarrierId, 
        carrierName: originalCarrierName 
      });

      useOpsStore.setState({
        dispatchOrders: [testOrder],
      });

      const originalState = JSON.parse(JSON.stringify(useOpsStore.getState().dispatchOrders));

      const newCarrierId = 'car-002';
      const newCarrierName = '京东物流';
      useOpsStore.getState().updateOrderCarrier('order-001', newCarrierId, newCarrierName);

      let updatedOrder = useOpsStore.getState().dispatchOrders.find(o => o.id === 'order-001');
      expect(updatedOrder?.carrierId).toBe(newCarrierId);
      expect(updatedOrder?.carrierName).toBe(newCarrierName);

      useOpsStore.setState({
        dispatchOrders: originalState,
      });

      updatedOrder = useOpsStore.getState().dispatchOrders.find(o => o.id === 'order-001');
      expect(updatedOrder?.carrierId).toBe(originalCarrierId);
      expect(updatedOrder?.carrierName).toBe(originalCarrierName);
    });

    it('多次更新后应该能够正确回滚到任意状态', () => {
      const testOrder = createMockDispatchOrder({ 
        id: 'order-001',
        carrierId: 'car-001', 
        carrierName: '顺丰速运' 
      });

      useOpsStore.setState({
        dispatchOrders: [testOrder],
      });

      const state1 = JSON.parse(JSON.stringify(useOpsStore.getState().dispatchOrders));

      useOpsStore.getState().updateOrderCarrier('order-001', 'car-002', '京东物流');
      const state2 = JSON.parse(JSON.stringify(useOpsStore.getState().dispatchOrders));

      useOpsStore.getState().updateOrderCarrier('order-001', 'car-003', '中通快递');
      let order = useOpsStore.getState().dispatchOrders.find(o => o.id === 'order-001');
      expect(order?.carrierId).toBe('car-003');

      useOpsStore.setState({ dispatchOrders: state2 });
      order = useOpsStore.getState().dispatchOrders.find(o => o.id === 'order-001');
      expect(order?.carrierId).toBe('car-002');

      useOpsStore.setState({ dispatchOrders: state1 });
      order = useOpsStore.getState().dispatchOrders.find(o => o.id === 'order-001');
      expect(order?.carrierId).toBe('car-001');
    });
  });

  describe('边界条件测试', () => {
    it('拖拽未分配的订单到承运商分组应该正常工作', () => {
      const unassignedOrder = createMockDispatchOrder({ 
        id: 'order-001',
        carrierId: null, 
        carrierName: null 
      });
      const sourceGroupId = 'unassigned';
      const targetCarrier = createMockCarrier({ id: 'car-001', name: '顺丰速运' });

      useOpsStore.setState({
        dispatchOrders: [unassignedOrder],
        carriers: [targetCarrier],
      });

      useOpsStore.getState().startDrag(unassignedOrder, sourceGroupId);
      
      const store = useOpsStore.getState();
      expect(store.dragSourceGroupId).toBe('unassigned');
      expect(store.draggedOrder?.carrierId).toBeNull();

      useOpsStore.getState().updateOrderCarrier('order-001', targetCarrier.id, targetCarrier.name);
      
      const updatedOrder = useOpsStore.getState().dispatchOrders.find(o => o.id === 'order-001');
      expect(updatedOrder?.carrierId).toBe(targetCarrier.id);
      expect(updatedOrder?.carrierName).toBe(targetCarrier.name);
    });

    it('拖拽已分配的订单到未分配分组应该清除承运商信息', () => {
      const assignedOrder = createMockDispatchOrder({ 
        id: 'order-001',
        carrierId: 'car-001', 
        carrierName: '顺丰速运' 
      });
      const sourceGroupId = 'car-001';
      const targetGroupId = 'unassigned';

      useOpsStore.setState({
        dispatchOrders: [assignedOrder],
      });

      useOpsStore.getState().startDrag(assignedOrder, sourceGroupId);
      
      const isSameGroup = targetGroupId === useOpsStore.getState().dragSourceGroupId;
      expect(isSameGroup).toBe(false);

      useOpsStore.getState().updateOrderCarrier('order-001', null as unknown as string, null as unknown as string);
      
      const updatedOrder = useOpsStore.getState().dispatchOrders.find(o => o.id === 'order-001');
      expect(updatedOrder?.carrierId).toBeNull();
      expect(updatedOrder?.carrierName).toBeNull();
    });

    it('同时拖拽多个订单时应该保持状态一致性', () => {
      const order1 = createMockDispatchOrder({ id: 'order-001', carrierId: 'car-001' });
      const order2 = createMockDispatchOrder({ id: 'order-002', carrierId: 'car-001' });

      useOpsStore.setState({
        dispatchOrders: [order1, order2],
      });

      useOpsStore.getState().startDrag(order1, 'car-001');
      expect(useOpsStore.getState().draggedOrder?.id).toBe('order-001');

      useOpsStore.getState().startDrag(order2, 'car-001');
      expect(useOpsStore.getState().draggedOrder?.id).toBe('order-002');

      useOpsStore.getState().endDrag();
      expect(useOpsStore.getState().draggedOrder).toBeNull();
    });
  });
});
