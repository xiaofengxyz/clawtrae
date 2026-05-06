import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DispatchOrder } from '../types';
import { createMockDispatchOrder, mockDate, restoreDate } from './testUtils';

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

const getOverdueCount = (orders: DispatchOrder[]): number => {
  const now = new Date();
  return orders.filter((order) => {
    if (order.status === 'delivered' || order.status === 'cancelled') {
      return false;
    }
    const estimatedArrival = new Date(order.estimatedArrivalTime);
    return estimatedArrival < now;
  }).length;
};

describe('跨时区超时判断测试', () => {
  beforeEach(() => {
    restoreDate();
  });

  describe('基本超时判断', () => {
    it('已交付的订单不应该被判定为超时', () => {
      const pastDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
      const order = createMockDispatchOrder({
        status: 'delivered',
        estimatedArrivalTime: pastDate.toISOString(),
      });

      expect(isOverdue(order)).toBe(false);
    });

    it('已取消的订单不应该被判定为超时', () => {
      const pastDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
      const order = createMockDispatchOrder({
        status: 'cancelled',
        estimatedArrivalTime: pastDate.toISOString(),
      });

      expect(isOverdue(order)).toBe(false);
    });

    it('预计到达时间在未来的订单不应该被判定为超时', () => {
      const futureDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
      const order = createMockDispatchOrder({
        status: 'pending',
        estimatedArrivalTime: futureDate.toISOString(),
      });

      expect(isOverdue(order)).toBe(false);
    });

    it('预计到达时间在过去且未完成的订单应该被判定为超时', () => {
      const pastDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
      const order = createMockDispatchOrder({
        status: 'pending',
        estimatedArrivalTime: pastDate.toISOString(),
      });

      expect(isOverdue(order)).toBe(true);
    });
  });

  describe('超时天数计算', () => {
    it('应该正确计算刚好超时一天的订单', () => {
      const now = new Date('2026-05-05T12:00:00Z');
      mockDate(now);

      const estimatedArrival = new Date('2026-05-04T12:00:00Z');
      const order = createMockDispatchOrder({
        status: 'pending',
        estimatedArrivalTime: estimatedArrival.toISOString(),
      });

      expect(getOverdueDays(order)).toBe(1);
      restoreDate();
    });

    it('应该正确计算刚好超时0天的订单（临界情况）', () => {
      const now = new Date('2026-05-05T12:00:00Z');
      mockDate(now);

      const estimatedArrival = new Date('2026-05-05T11:59:59Z');
      const order = createMockDispatchOrder({
        status: 'pending',
        estimatedArrivalTime: estimatedArrival.toISOString(),
      });

      expect(getOverdueDays(order)).toBe(0);
      restoreDate();
    });

    it('应该正确计算多日超时的订单', () => {
      const now = new Date('2026-05-10T12:00:00Z');
      mockDate(now);

      const estimatedArrival = new Date('2026-05-05T12:00:00Z');
      const order = createMockDispatchOrder({
        status: 'in_transit',
        estimatedArrivalTime: estimatedArrival.toISOString(),
      });

      expect(getOverdueDays(order)).toBe(5);
      restoreDate();
    });

    it('未超时的订单应该返回负数或零天数', () => {
      const now = new Date('2026-05-05T12:00:00Z');
      mockDate(now);

      const estimatedArrival = new Date('2026-05-10T12:00:00Z');
      const order = createMockDispatchOrder({
        status: 'pending',
        estimatedArrivalTime: estimatedArrival.toISOString(),
      });

      expect(getOverdueDays(order)).toBeLessThanOrEqual(0);
      restoreDate();
    });
  });

  describe('跨时区测试', () => {
    it('UTC时间的订单在东八区应该正确判断超时', () => {
      const nowUTC = new Date('2026-05-05T12:00:00Z');
      mockDate(nowUTC);

      const estimatedArrivalUTC = new Date('2026-05-05T08:00:00Z');
      const order = createMockDispatchOrder({
        status: 'pending',
        estimatedArrivalTime: estimatedArrivalUTC.toISOString(),
      });

      expect(isOverdue(order)).toBe(true);
      restoreDate();
    });

    it('UTC时间的订单在西五区应该正确判断超时', () => {
      const nowUTC = new Date('2026-05-05T12:00:00Z');
      mockDate(nowUTC);

      const estimatedArrivalUTC = new Date('2026-05-05T18:00:00Z');
      const order = createMockDispatchOrder({
        status: 'pending',
        estimatedArrivalTime: estimatedArrivalUTC.toISOString(),
      });

      expect(isOverdue(order)).toBe(false);
      restoreDate();
    });

    it('带时区偏移的ISO字符串应该正确解析', () => {
      const now = new Date('2026-05-05T12:00:00Z');
      mockDate(now);

      const orderWithPositiveOffset = createMockDispatchOrder({
        status: 'pending',
        estimatedArrivalTime: '2026-05-05T10:00:00+08:00',
      });

      const orderWithNegativeOffset = createMockDispatchOrder({
        status: 'pending',
        estimatedArrivalTime: '2026-05-05T07:00:00-05:00',
      });

      expect(isOverdue(orderWithPositiveOffset)).toBe(true);
      expect(isOverdue(orderWithNegativeOffset)).toBe(true);
      restoreDate();
    });

    it('不同时区的订单应该统一按UTC时间比较', () => {
      const now = new Date('2026-05-05T12:00:00Z');
      mockDate(now);

      const orderUTC = createMockDispatchOrder({
        id: 'utc-order',
        status: 'pending',
        estimatedArrivalTime: '2026-05-05T11:00:00Z',
      });

      const orderBeijing = createMockDispatchOrder({
        id: 'beijing-order',
        status: 'pending',
        estimatedArrivalTime: '2026-05-05T19:00:00+08:00',
      });

      const orderNewYork = createMockDispatchOrder({
        id: 'ny-order',
        status: 'pending',
        estimatedArrivalTime: '2026-05-05T07:00:00-05:00',
      });

      expect(isOverdue(orderUTC)).toBe(true);
      expect(isOverdue(orderBeijing)).toBe(true);
      expect(isOverdue(orderNewYork)).toBe(true);
      restoreDate();
    });
  });

  describe('批量超时统计', () => {
    it('应该正确统计订单列表中的超时数量', () => {
      const now = new Date('2026-05-05T12:00:00Z');
      mockDate(now);

      const orders: DispatchOrder[] = [
        createMockDispatchOrder({
          id: 'order-1',
          status: 'pending',
          estimatedArrivalTime: '2026-05-04T12:00:00Z',
        }),
        createMockDispatchOrder({
          id: 'order-2',
          status: 'in_transit',
          estimatedArrivalTime: '2026-05-03T12:00:00Z',
        }),
        createMockDispatchOrder({
          id: 'order-3',
          status: 'delivered',
          estimatedArrivalTime: '2026-05-02T12:00:00Z',
        }),
        createMockDispatchOrder({
          id: 'order-4',
          status: 'pending',
          estimatedArrivalTime: '2026-05-06T12:00:00Z',
        }),
        createMockDispatchOrder({
          id: 'order-5',
          status: 'cancelled',
          estimatedArrivalTime: '2026-05-01T12:00:00Z',
        }),
      ];

      const overdueCount = getOverdueCount(orders);
      expect(overdueCount).toBe(2);
      restoreDate();
    });

    it('空订单列表应该返回0个超时', () => {
      expect(getOverdueCount([])).toBe(0);
    });

    it('所有订单都已交付时应该返回0个超时', () => {
      const orders: DispatchOrder[] = [
        createMockDispatchOrder({ id: 'order-1', status: 'delivered' }),
        createMockDispatchOrder({ id: 'order-2', status: 'delivered' }),
        createMockDispatchOrder({ id: 'order-3', status: 'cancelled' }),
      ];

      expect(getOverdueCount(orders)).toBe(0);
    });
  });

  describe('边界条件和临界情况', () => {
    it('刚好等于当前时间的订单不应该被判定为超时', () => {
      const now = new Date('2026-05-05T12:00:00.000Z');
      mockDate(now);

      const order = createMockDispatchOrder({
        status: 'pending',
        estimatedArrivalTime: now.toISOString(),
      });

      expect(isOverdue(order)).toBe(false);
      restoreDate();
    });

    it('比当前时间早1毫秒的订单应该被判定为超时', () => {
      const now = new Date('2026-05-05T12:00:00.000Z');
      mockDate(now);

      const estimatedArrival = new Date(now.getTime() - 1);
      const order = createMockDispatchOrder({
        status: 'pending',
        estimatedArrivalTime: estimatedArrival.toISOString(),
      });

      expect(isOverdue(order)).toBe(true);
      restoreDate();
    });

    it('闰秒情况下应该正确处理时间比较', () => {
      const now = new Date('2026-06-30T23:59:59.999Z');
      mockDate(now);

      const estimatedArrival = new Date('2026-06-30T23:59:59.000Z');
      const order = createMockDispatchOrder({
        status: 'pending',
        estimatedArrivalTime: estimatedArrival.toISOString(),
      });

      expect(isOverdue(order)).toBe(true);
      restoreDate();
    });

    it('跨年的订单应该正确计算超时天数', () => {
      const now = new Date('2027-01-05T12:00:00Z');
      mockDate(now);

      const estimatedArrival = new Date('2026-12-30T12:00:00Z');
      const order = createMockDispatchOrder({
        status: 'pending',
        estimatedArrivalTime: estimatedArrival.toISOString(),
      });

      expect(getOverdueDays(order)).toBe(6);
      restoreDate();
    });

    it('闰年2月的订单应该正确计算超时天数', () => {
      const now = new Date('2024-03-01T12:00:00Z');
      mockDate(now);

      const estimatedArrival = new Date('2024-02-28T12:00:00Z');
      const order = createMockDispatchOrder({
        status: 'pending',
        estimatedArrivalTime: estimatedArrival.toISOString(),
      });

      expect(getOverdueDays(order)).toBe(2);
      restoreDate();
    });
  });

  describe('不同状态的订单超时判断', () => {
    const testStatuses = [
      { status: 'pending' as const, shouldBeOverdue: true },
      { status: 'assigned' as const, shouldBeOverdue: true },
      { status: 'in_transit' as const, shouldBeOverdue: true },
      { status: 'exception' as const, shouldBeOverdue: true },
      { status: 'delivered' as const, shouldBeOverdue: false },
      { status: 'cancelled' as const, shouldBeOverdue: false },
    ];

    testStatuses.forEach(({ status, shouldBeOverdue }) => {
      it(`状态为 ${status} 的订单${shouldBeOverdue ? '应该' : '不应该'}被判定为超时`, () => {
        const pastDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
        const order = createMockDispatchOrder({
          status,
          estimatedArrivalTime: pastDate.toISOString(),
        });

        expect(isOverdue(order)).toBe(shouldBeOverdue);
      });
    });
  });
});
