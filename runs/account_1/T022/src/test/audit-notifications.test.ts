import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useOpsStore } from '../state/useOpsStore';
import { AuditEventAction, NotificationType } from '../types';

describe('审计提示测试', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    useOpsStore.setState(useOpsStore.getInitialState());
  });

  describe('审计事件管理', () => {
    it('应该能够添加审计事件', () => {
      const store = useOpsStore.getState();
      
      expect(store.auditEvents.length).toBe(0);

      store.addAuditEvent({
        entityType: 'dispatch_order',
        entityId: 'order-001',
        action: 'create',
        description: '创建调度单',
        operator: '测试用户',
        operatorId: 'user-001',
        timestamp: new Date().toISOString(),
        details: { orderNo: 'DO20260505000001' },
        ipAddress: '192.168.1.100',
      });

      const updatedStore = useOpsStore.getState();
      expect(updatedStore.auditEvents.length).toBe(1);
      expect(updatedStore.auditEvents[0].action).toBe('create');
      expect(updatedStore.auditEvents[0].entityId).toBe('order-001');
    });

    it('应该能够设置审计事件列表', () => {
      const store = useOpsStore.getState();
      
      const mockEvents = [
        {
          id: 'audit-001',
          entityType: 'dispatch_order' as const,
          entityId: 'order-001',
          action: 'create' as AuditEventAction,
          description: '创建调度单',
          operator: '用户A',
          operatorId: 'user-001',
          timestamp: new Date().toISOString(),
          details: {},
          ipAddress: '192.168.1.100',
        },
        {
          id: 'audit-002',
          entityType: 'dispatch_order' as const,
          entityId: 'order-001',
          action: 'assign' as AuditEventAction,
          description: '分配承运商',
          operator: '用户B',
          operatorId: 'user-002',
          timestamp: new Date().toISOString(),
          details: {},
          ipAddress: '192.168.1.101',
        },
      ];

      store.setAuditEvents(mockEvents);
      
      const updatedStore = useOpsStore.getState();
      expect(updatedStore.auditEvents.length).toBe(2);
      expect(updatedStore.auditEvents[0].id).toBe('audit-001');
      expect(updatedStore.auditEvents[1].id).toBe('audit-002');
    });

    it('添加审计事件应该添加到列表开头', () => {
      const store = useOpsStore.getState();

      store.addAuditEvent({
        entityType: 'dispatch_order',
        entityId: 'order-001',
        action: 'create',
        description: '创建调度单',
        operator: '用户A',
        operatorId: 'user-001',
        timestamp: new Date().toISOString(),
        details: {},
        ipAddress: '192.168.1.100',
      });

      const firstEventId = useOpsStore.getState().auditEvents[0].id;

      store.addAuditEvent({
        entityType: 'dispatch_order',
        entityId: 'order-001',
        action: 'assign',
        description: '分配承运商',
        operator: '用户B',
        operatorId: 'user-002',
        timestamp: new Date().toISOString(),
        details: {},
        ipAddress: '192.168.1.101',
      });

      const updatedStore = useOpsStore.getState();
      expect(updatedStore.auditEvents[0].id).not.toBe(firstEventId);
      expect(updatedStore.auditEvents[1].id).toBe(firstEventId);
    });

    it('审计事件应该自动生成唯一ID', () => {
      const store = useOpsStore.getState();

      store.addAuditEvent({
        entityType: 'dispatch_order',
        entityId: 'order-001',
        action: 'create',
        description: '创建调度单',
        operator: '用户A',
        operatorId: 'user-001',
        timestamp: new Date().toISOString(),
        details: {},
        ipAddress: '192.168.1.100',
      });

      store.addAuditEvent({
        entityType: 'dispatch_order',
        entityId: 'order-001',
        action: 'assign',
        description: '分配承运商',
        operator: '用户B',
        operatorId: 'user-002',
        timestamp: new Date().toISOString(),
        details: {},
        ipAddress: '192.168.1.101',
      });

      const updatedStore = useOpsStore.getState();
      expect(updatedStore.auditEvents[0].id).not.toBe(updatedStore.auditEvents[1].id);
      expect(updatedStore.auditEvents[0].id).toMatch(/^audit-/);
      expect(updatedStore.auditEvents[1].id).toMatch(/^audit-/);
    });
  });

  describe('通知管理', () => {
    it('应该能够添加通知', () => {
      const store = useOpsStore.getState();
      
      expect(store.notifications.length).toBe(0);

      store.addNotification({
        type: 'success',
        title: '操作成功',
        message: '调度单已成功创建',
      });

      const updatedStore = useOpsStore.getState();
      expect(updatedStore.notifications.length).toBe(1);
      expect(updatedStore.notifications[0].type).toBe('success');
      expect(updatedStore.notifications[0].title).toBe('操作成功');
      expect(updatedStore.notifications[0].read).toBe(false);
    });

    it('应该能够移除通知', () => {
      const store = useOpsStore.getState();

      store.addNotification({
        type: 'info',
        title: '通知1',
        message: '消息1',
      });

      const notificationId = useOpsStore.getState().notifications[0].id;

      store.addNotification({
        type: 'warning',
        title: '通知2',
        message: '消息2',
      });

      expect(useOpsStore.getState().notifications.length).toBe(2);

      store.removeNotification(notificationId);

      const updatedStore = useOpsStore.getState();
      expect(updatedStore.notifications.length).toBe(1);
      expect(updatedStore.notifications[0].title).toBe('通知2');
    });

    it('应该能够标记通知为已读', () => {
      const store = useOpsStore.getState();

      store.addNotification({
        type: 'error',
        title: '错误通知',
        message: '操作失败',
      });

      const notificationId = useOpsStore.getState().notifications[0].id;
      expect(useOpsStore.getState().notifications[0].read).toBe(false);

      store.markNotificationAsRead(notificationId);

      const updatedStore = useOpsStore.getState();
      expect(updatedStore.notifications[0].read).toBe(true);
    });

    it('应该能够清除所有通知', () => {
      const store = useOpsStore.getState();

      store.addNotification({ type: 'info', title: '通知1', message: '消息1' });
      store.addNotification({ type: 'success', title: '通知2', message: '消息2' });
      store.addNotification({ type: 'warning', title: '通知3', message: '消息3' });

      expect(useOpsStore.getState().notifications.length).toBe(3);

      store.clearAllNotifications();

      const updatedStore = useOpsStore.getState();
      expect(updatedStore.notifications.length).toBe(0);
    });

    it('添加通知应该添加到列表开头', () => {
      const store = useOpsStore.getState();

      store.addNotification({ type: 'info', title: '旧通知', message: '较早的消息' });
      const oldNotificationId = useOpsStore.getState().notifications[0].id;

      store.addNotification({ type: 'success', title: '新通知', message: '较新的消息' });

      const updatedStore = useOpsStore.getState();
      expect(updatedStore.notifications[0].id).not.toBe(oldNotificationId);
      expect(updatedStore.notifications[1].id).toBe(oldNotificationId);
    });

    it('通知应该自动生成唯一ID', () => {
      const store = useOpsStore.getState();

      store.addNotification({ type: 'info', title: '通知1', message: '消息1' });
      store.addNotification({ type: 'info', title: '通知2', message: '消息2' });

      const updatedStore = useOpsStore.getState();
      expect(updatedStore.notifications[0].id).not.toBe(updatedStore.notifications[1].id);
      expect(updatedStore.notifications[0].id).toMatch(/^notif-/);
    });

    it('移除不存在的通知应该不报错', () => {
      const store = useOpsStore.getState();

      store.addNotification({ type: 'info', title: '通知', message: '消息' });

      expect(() => {
        store.removeNotification('non-existent-id');
      }).not.toThrow();

      expect(useOpsStore.getState().notifications.length).toBe(1);
    });

    it('标记不存在的通知为已读应该不报错', () => {
      const store = useOpsStore.getState();

      store.addNotification({ type: 'info', title: '通知', message: '消息' });

      expect(() => {
        store.markNotificationAsRead('non-existent-id');
      }).not.toThrow();

      const updatedStore = useOpsStore.getState();
      expect(updatedStore.notifications[0].read).toBe(false);
    });
  });

  describe('通知类型测试', () => {
    const notificationTypes: { type: NotificationType; expectedMessage: string }[] = [
      { type: 'success', expectedMessage: '操作成功' },
      { type: 'error', expectedMessage: '操作失败' },
      { type: 'warning', expectedMessage: '警告' },
      { type: 'info', expectedMessage: '提示' },
    ];

    notificationTypes.forEach(({ type, expectedMessage }) => {
      it(`应该支持 ${type} 类型的通知`, () => {
        const store = useOpsStore.getState();

        store.addNotification({
          type,
          title: `${type} 通知`,
          message: expectedMessage,
        });

        const updatedStore = useOpsStore.getState();
        expect(updatedStore.notifications[0].type).toBe(type);
        expect(updatedStore.notifications[0].message).toBe(expectedMessage);
      });
    });
  });

  describe('审计事件类型测试', () => {
    const auditActions: { action: AuditEventAction; description: string }[] = [
      { action: 'create', description: '创建调度单' },
      { action: 'update', description: '更新调度单' },
      { action: 'assign', description: '分配承运商' },
      { action: 'reassign', description: '改派调度单' },
      { action: 'cancel', description: '取消调度单' },
      { action: 'status_change', description: '状态变更' },
      { action: 'priority_change', description: '优先级变更' },
    ];

    auditActions.forEach(({ action, description }) => {
      it(`应该支持 ${action} 类型的审计事件`, () => {
        const store = useOpsStore.getState();

        store.addAuditEvent({
          entityType: 'dispatch_order',
          entityId: 'order-001',
          action,
          description,
          operator: '测试用户',
          operatorId: 'user-001',
          timestamp: new Date().toISOString(),
          details: {},
          ipAddress: '127.0.0.1',
        });

        const updatedStore = useOpsStore.getState();
        expect(updatedStore.auditEvents[0].action).toBe(action);
        expect(updatedStore.auditEvents[0].description).toBe(description);
      });
    });
  });

  describe('未读通知统计', () => {
    it('新添加的通知应该是未读状态', () => {
      const store = useOpsStore.getState();

      store.addNotification({ type: 'info', title: '通知', message: '消息' });
      store.addNotification({ type: 'success', title: '通知2', message: '消息2' });

      const updatedStore = useOpsStore.getState();
      const unreadCount = updatedStore.notifications.filter(n => !n.read).length;
      expect(unreadCount).toBe(2);
    });

    it('标记已读后未读统计应该减少', () => {
      const store = useOpsStore.getState();

      store.addNotification({ type: 'info', title: '通知1', message: '消息1' });
      store.addNotification({ type: 'success', title: '通知2', message: '消息2' });
      store.addNotification({ type: 'warning', title: '通知3', message: '消息3' });

      const notificationId = useOpsStore.getState().notifications[1].id;
      store.markNotificationAsRead(notificationId);

      const updatedStore = useOpsStore.getState();
      const unreadCount = updatedStore.notifications.filter(n => !n.read).length;
      expect(unreadCount).toBe(2);
    });
  });

  describe('审计事件详情存储', () => {
    it('应该能够存储复杂的详情对象', () => {
      const store = useOpsStore.getState();

      const complexDetails = {
        orderNo: 'DO20260505000001',
        fromCarrierId: 'car-001',
        fromCarrierName: '顺丰速运',
        toCarrierId: 'car-002',
        toCarrierName: '京东物流',
        reason: '客户要求改派',
        items: [
          { sku: 'SKU00001', name: '电子产品', quantity: 10 },
          { sku: 'SKU00002', name: '服装', quantity: 5 },
        ],
        nested: {
          level1: {
            level2: 'deep value',
          },
        },
      };

      store.addAuditEvent({
        entityType: 'dispatch_order',
        entityId: 'order-001',
        action: 'reassign',
        description: '改派调度单',
        operator: '调度员',
        operatorId: 'user-002',
        timestamp: new Date().toISOString(),
        details: complexDetails,
        ipAddress: '192.168.1.100',
      });

      const updatedStore = useOpsStore.getState();
      expect(updatedStore.auditEvents[0].details).toEqual(complexDetails);
      expect(updatedStore.auditEvents[0].details.fromCarrierName).toBe('顺丰速运');
      expect(updatedStore.auditEvents[0].details.items?.length).toBe(2);
      expect((updatedStore.auditEvents[0].details.nested as Record<string, unknown>)?.level1).toBeDefined();
    });
  });

  describe('场景测试', () => {
    it('改派成功后应该添加审计事件和成功通知', () => {
      const store = useOpsStore.getState();

      store.addNotification({
        type: 'success',
        title: '改派成功',
        message: '调度单已成功改派给 京东物流',
      });

      store.addAuditEvent({
        entityType: 'dispatch_order',
        entityId: 'order-001',
        action: 'reassign',
        description: '改派调度单从 顺丰速运 到 京东物流',
        operator: '当前用户',
        operatorId: 'current-user',
        timestamp: new Date().toISOString(),
        details: {
          fromCarrierId: 'car-001',
          fromCarrierName: '顺丰速运',
          toCarrierId: 'car-002',
          toCarrierName: '京东物流',
          orderNo: 'DO20260505000001',
        },
        ipAddress: '127.0.0.1',
      });

      const updatedStore = useOpsStore.getState();
      expect(updatedStore.notifications.length).toBe(1);
      expect(updatedStore.notifications[0].type).toBe('success');
      expect(updatedStore.notifications[0].title).toBe('改派成功');

      expect(updatedStore.auditEvents.length).toBe(1);
      expect(updatedStore.auditEvents[0].action).toBe('reassign');
      expect(updatedStore.auditEvents[0].details.fromCarrierName).toBe('顺丰速运');
      expect(updatedStore.auditEvents[0].details.toCarrierName).toBe('京东物流');
    });

    it('改派失败后应该添加错误通知', () => {
      const store = useOpsStore.getState();

      store.addNotification({
        type: 'error',
        title: '改派失败',
        message: '网络连接超时，请稍后重试',
      });

      const updatedStore = useOpsStore.getState();
      expect(updatedStore.notifications.length).toBe(1);
      expect(updatedStore.notifications[0].type).toBe('error');
      expect(updatedStore.notifications[0].title).toBe('改派失败');
      expect(updatedStore.notifications[0].message).toBe('网络连接超时，请稍后重试');
    });

    it('拖拽到同一分组应该显示警告通知', () => {
      const store = useOpsStore.getState();

      store.addNotification({
        type: 'warning',
        title: '无需改派',
        message: '调度单已在当前分组中',
      });

      const updatedStore = useOpsStore.getState();
      expect(updatedStore.notifications[0].type).toBe('warning');
      expect(updatedStore.notifications[0].title).toBe('无需改派');
    });

    it('操作流应该正确记录审计事件序列', () => {
      const store = useOpsStore.getState();

      store.addAuditEvent({
        entityType: 'dispatch_order',
        entityId: 'order-001',
        action: 'create',
        description: '创建调度单',
        operator: '系统管理员',
        operatorId: 'user-001',
        timestamp: new Date(Date.now() - 3600000).toISOString(),
        details: { orderNo: 'DO20260505000001', status: 'pending' },
        ipAddress: '192.168.1.100',
      });

      store.addAuditEvent({
        entityType: 'dispatch_order',
        entityId: 'order-001',
        action: 'assign',
        description: '分配承运商',
        operator: '调度员张三',
        operatorId: 'user-002',
        timestamp: new Date(Date.now() - 1800000).toISOString(),
        details: { from: null, to: 'car-001', carrierName: '顺丰速运' },
        ipAddress: '192.168.1.101',
      });

      store.addAuditEvent({
        entityType: 'dispatch_order',
        entityId: 'order-001',
        action: 'status_change',
        description: '状态变更为运输中',
        operator: '系统',
        operatorId: 'system',
        timestamp: new Date(Date.now() - 600000).toISOString(),
        details: { fromStatus: 'assigned', toStatus: 'in_transit' },
        ipAddress: '127.0.0.1',
      });

      const updatedStore = useOpsStore.getState();
      expect(updatedStore.auditEvents.length).toBe(3);
      expect(updatedStore.auditEvents[0].action).toBe('status_change');
      expect(updatedStore.auditEvents[1].action).toBe('assign');
      expect(updatedStore.auditEvents[2].action).toBe('create');
    });
  });
});
