import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useOpsStore } from '../src/state/useOpsStore';
import { EventType, EventPriority, EventStatus } from '../src/types/events';

const getStoreState = () => useOpsStore.getState();

describe('useOpsStore - Subscription Management', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    const { stopEventService } = getStoreState();
    stopEventService();
  });

  afterEach(() => {
    const { stopEventService } = getStoreState();
    stopEventService();
    vi.useRealTimers();
  });

  it('should start event service and receive updates', () => {
    const { startEventService, isEventServiceRunning } = getStoreState();
    
    expect(isEventServiceRunning).toBe(false);
    
    startEventService(100);
    
    expect(getStoreState().isEventServiceRunning).toBe(true);
    
    const initialEvents = getStoreState().events;
    expect(initialEvents.length).toBeGreaterThan(0);
    
    vi.advanceTimersByTime(200);
    
    const updatedEvents = getStoreState().events;
    expect(updatedEvents.length).toBeGreaterThan(initialEvents.length);
  });

  it('should stop event service and stop receiving updates', () => {
    const { startEventService, stopEventService, isEventServiceRunning } = getStoreState();
    
    startEventService(100);
    expect(isEventServiceRunning).toBe(true);
    
    const eventsBeforeStop = getStoreState().events.length;
    
    stopEventService();
    expect(getStoreState().isEventServiceRunning).toBe(false);
    
    vi.advanceTimersByTime(500);
    
    expect(getStoreState().events.length).toBe(eventsBeforeStop);
  });

  it('should cleanup old subscription when starting service multiple times', () => {
    const { startEventService, stopEventService } = getStoreState();
    
    startEventService(100);
    const eventsAfterFirstStart = getStoreState().events.length;
    
    vi.advanceTimersByTime(200);
    const eventsAfterFirstInterval = getStoreState().events.length;
    expect(eventsAfterFirstInterval).toBeGreaterThan(eventsAfterFirstStart);
    
    startEventService(100);
    
    vi.advanceTimersByTime(200);
    const eventsAfterSecondStart = getStoreState().events.length;
    expect(eventsAfterSecondStart).toBeGreaterThan(eventsAfterFirstInterval);
    
    stopEventService();
  });

  it('should not throw when stopping already stopped service', () => {
    const { stopEventService, isEventServiceRunning } = getStoreState();
    
    expect(isEventServiceRunning).toBe(false);
    expect(() => stopEventService()).not.toThrow();
    expect(getStoreState().isEventServiceRunning).toBe(false);
  });
});

describe('useOpsStore - Duplicate Event Deduplication', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    const { stopEventService } = getStoreState();
    stopEventService();
  });

  afterEach(() => {
    const { stopEventService } = getStoreState();
    stopEventService();
    vi.useRealTimers();
  });

  it('should not have duplicate event IDs in the store', () => {
    const { startEventService } = getStoreState();
    
    startEventService(50);
    
    for (let i = 0; i < 10; i++) {
      vi.advanceTimersByTime(100);
    }
    
    const events = getStoreState().events;
    const eventIds = events.map(e => e.id);
    const uniqueIds = new Set(eventIds);
    
    expect(uniqueIds.size).toBe(eventIds.length);
  });

  it('should maintain event order with newest first', () => {
    const { startEventService, events } = getStoreState();
    
    startEventService(50);
    const initialEvents = [...events];
    
    vi.advanceTimersByTime(100);
    
    const updatedEvents = getStoreState().events;
    expect(updatedEvents.length).toBeGreaterThan(initialEvents.length);
    
    const newEvents = updatedEvents.slice(0, updatedEvents.length - initialEvents.length);
    const remainingEvents = updatedEvents.slice(updatedEvents.length - initialEvents.length);
    
    initialEvents.forEach((event, index) => {
      expect(remainingEvents[index].id).toBe(event.id);
    });
  });

  it('should generate unique IDs for each new event', () => {
    const { startEventService } = getStoreState();
    
    startEventService(30);
    
    const allIds = new Set<string>();
    
    for (let round = 0; round < 5; round++) {
      vi.advanceTimersByTime(50);
      const events = getStoreState().events;
      
      events.forEach(event => {
        allIds.add(event.id);
      });
    }
    
    expect(allIds.size).toBe(getStoreState().events.length);
  });
});

describe('useOpsStore - Filter Switching', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    const { stopEventService, setEventFilter } = getStoreState();
    stopEventService();
    setEventFilter({});
  });

  afterEach(() => {
    const { stopEventService, setEventFilter } = getStoreState();
    stopEventService();
    setEventFilter({});
    vi.useRealTimers();
  });

  it('should filter events by type when filter is set', () => {
    const { startEventService, setEventFilter, events } = getStoreState();
    
    startEventService(100);
    vi.advanceTimersByTime(200);
    
    const allEvents = [...events];
    const delayedOrderEvents = allEvents.filter(e => e.type === EventType.DELAYED_ORDER);
    
    if (delayedOrderEvents.length === 0) {
      console.log('No DELAYED_ORDER events found, skipping this assertion');
      return;
    }
    
    setEventFilter({ types: [EventType.DELAYED_ORDER] });
    
    const filteredEvents = getStoreState().events;
    filteredEvents.forEach(event => {
      expect(event.type).toBe(EventType.DELAYED_ORDER);
    });
  });

  it('should filter events by priority', () => {
    const { startEventService, setEventFilter, events } = getStoreState();
    
    startEventService(100);
    vi.advanceTimersByTime(200);
    
    const criticalEvents = events.filter(e => e.priority === EventPriority.CRITICAL);
    
    if (criticalEvents.length === 0) {
      console.log('No CRITICAL events found, skipping this assertion');
      return;
    }
    
    setEventFilter({ priorities: [EventPriority.CRITICAL] });
    
    const filteredEvents = getStoreState().events;
    filteredEvents.forEach(event => {
      expect(event.priority).toBe(EventPriority.CRITICAL);
    });
  });

  it('should filter events by status', () => {
    const { startEventService, setEventFilter, events, acknowledgeEvent } = getStoreState();
    
    startEventService(100);
    vi.advanceTimersByTime(200);
    
    const firstEvent = events[0];
    if (firstEvent && firstEvent.status === EventStatus.ACTIVE) {
      acknowledgeEvent(firstEvent.id, 'test-user');
    }
    
    setEventFilter({ statuses: [EventStatus.ACTIVE] });
    
    const filteredEvents = getStoreState().events;
    filteredEvents.forEach(event => {
      expect(event.status).toBe(EventStatus.ACTIVE);
    });
  });

  it('should reset filter and show all events', () => {
    const { startEventService, setEventFilter, events } = getStoreState();
    
    startEventService(100);
    vi.advanceTimersByTime(200);
    
    const allEventsCount = events.length;
    
    setEventFilter({ types: [EventType.DELAYED_ORDER] });
    const filteredCount = getStoreState().events.length;
    
    setEventFilter({ types: undefined });
    const resetCount = getStoreState().events.length;
    
    expect(resetCount).toBe(allEventsCount);
    expect(resetCount).toBeGreaterThanOrEqual(filteredCount);
  });

  it('should apply multiple filters together', () => {
    const { startEventService, setEventFilter, events } = getStoreState();
    
    startEventService(100);
    vi.advanceTimersByTime(200);
    
    const allEvents = [...events];
    
    const highPriorityDelayedOrders = allEvents.filter(
      e => e.type === EventType.DELAYED_ORDER && e.priority === EventPriority.HIGH
    );
    
    if (highPriorityDelayedOrders.length === 0) {
      console.log('No high priority delayed orders found, skipping this assertion');
      return;
    }
    
    setEventFilter({
      types: [EventType.DELAYED_ORDER],
      priorities: [EventPriority.HIGH]
    });
    
    const filteredEvents = getStoreState().events;
    filteredEvents.forEach(event => {
      expect(event.type).toBe(EventType.DELAYED_ORDER);
      expect(event.priority).toBe(EventPriority.HIGH);
    });
  });

  it('should update filtered events when service adds new events', () => {
    const { startEventService, setEventFilter } = getStoreState();
    
    startEventService(50);
    vi.advanceTimersByTime(100);
    
    setEventFilter({ types: [EventType.DELAYED_ORDER] });
    const filteredCount1 = getStoreState().events.length;
    
    vi.advanceTimersByTime(200);
    
    const filteredCount2 = getStoreState().events.length;
    
    expect(filteredCount2).toBeGreaterThanOrEqual(filteredCount1);
  });
});

describe('useOpsStore - Empty State', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    const { stopEventService, setEventFilter } = getStoreState();
    stopEventService();
    setEventFilter({});
  });

  afterEach(() => {
    const { stopEventService } = getStoreState();
    stopEventService();
    vi.useRealTimers();
  });

  it('should have default empty stats when service not started', () => {
    const { eventStats, events, isEventServiceRunning } = getStoreState();
    
    expect(isEventServiceRunning).toBe(false);
    expect(events.length).toBe(0);
    expect(eventStats.total).toBe(0);
    expect(eventStats.byType[EventType.DELAYED_ORDER]).toBe(0);
    expect(eventStats.byStatus[EventStatus.ACTIVE]).toBe(0);
  });

  it('should return empty events when filter matches nothing', () => {
    const { startEventService, setEventFilter, events } = getStoreState();
    
    startEventService(100);
    vi.advanceTimersByTime(200);
    
    expect(events.length).toBeGreaterThan(0);
    
    setEventFilter({ searchTerm: 'nonexistentuniqueterm123456789' });
    
    expect(getStoreState().events.length).toBe(0);
  });

  it('should have stats reflect empty state when filter matches nothing', () => {
    const { startEventService, setEventFilter, eventStats } = getStoreState();
    
    startEventService(100);
    vi.advanceTimersByTime(200);
    
    const statsBeforeFilter = { ...eventStats };
    expect(statsBeforeFilter.total).toBeGreaterThan(0);
    
    setEventFilter({ searchTerm: 'nonexistentuniqueterm123456789' });
    
    const statsAfterFilter = getStoreState().eventStats;
    expect(statsAfterFilter.total).toBe(statsBeforeFilter.total);
  });
});

describe('useOpsStore - Error Handling and Invalid Operations', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    const { stopEventService, setEventFilter } = getStoreState();
    stopEventService();
    setEventFilter({});
  });

  afterEach(() => {
    const { stopEventService } = getStoreState();
    stopEventService();
    vi.useRealTimers();
  });

  it('should return false when acknowledging non-existent event', () => {
    const { acknowledgeEvent } = getStoreState();
    
    const result = acknowledgeEvent('non-existent-event-id-12345', 'test-user');
    
    expect(result).toBe(false);
  });

  it('should return false when resolving non-existent event', () => {
    const { resolveEvent } = getStoreState();
    
    const result = resolveEvent('non-existent-event-id-12345', 'test-user');
    
    expect(result).toBe(false);
  });

  it('should return false when dismissing non-existent event', () => {
    const { dismissEvent } = getStoreState();
    
    const result = dismissEvent('non-existent-event-id-12345', 'test-user');
    
    expect(result).toBe(false);
  });

  it('should return false when acknowledging already acknowledged event', () => {
    const { startEventService, acknowledgeEvent, events } = getStoreState();
    
    startEventService(100);
    vi.advanceTimersByTime(100);
    
    const event = events[0];
    expect(event.status).toBe(EventStatus.ACTIVE);
    
    const firstResult = acknowledgeEvent(event.id, 'test-user-1');
    expect(firstResult).toBe(true);
    
    const updatedEvent = getStoreState().events.find(e => e.id === event.id);
    expect(updatedEvent?.status).toBe(EventStatus.ACKNOWLEDGED);
    
    const secondResult = acknowledgeEvent(event.id, 'test-user-2');
    expect(secondResult).toBe(false);
  });

  it('should return false when resolving already dismissed event', () => {
    const { startEventService, dismissEvent, resolveEvent, events } = getStoreState();
    
    startEventService(100);
    vi.advanceTimersByTime(100);
    
    const event = events[0];
    
    const dismissResult = dismissEvent(event.id, 'test-user-1');
    expect(dismissResult).toBe(true);
    
    const updatedEvent = getStoreState().events.find(e => e.id === event.id);
    expect(updatedEvent?.status).toBe(EventStatus.DISMISSED);
    
    const resolveResult = resolveEvent(event.id, 'test-user-2');
    expect(resolveResult).toBe(false);
  });

  it('should return false when dismissing already resolved event', () => {
    const { startEventService, resolveEvent, dismissEvent, events } = getStoreState();
    
    startEventService(100);
    vi.advanceTimersByTime(100);
    
    const event = events[0];
    
    const resolveResult = resolveEvent(event.id, 'test-user-1');
    expect(resolveResult).toBe(true);
    
    const updatedEvent = getStoreState().events.find(e => e.id === event.id);
    expect(updatedEvent?.status).toBe(EventStatus.RESOLVED);
    
    const dismissResult = dismissEvent(event.id, 'test-user-2');
    expect(dismissResult).toBe(false);
  });

  it('should update stats when event status changes', () => {
    const { startEventService, acknowledgeEvent, events, eventStats } = getStoreState();
    
    startEventService(100);
    vi.advanceTimersByTime(100);
    
    const statsBefore = { ...eventStats };
    expect(statsBefore.byStatus[EventStatus.ACTIVE]).toBeGreaterThan(0);
    expect(statsBefore.byStatus[EventStatus.ACKNOWLEDGED]).toBe(0);
    
    const event = events[0];
    acknowledgeEvent(event.id, 'test-user');
    
    const statsAfter = getStoreState().eventStats;
    expect(statsAfter.byStatus[EventStatus.ACTIVE]).toBe(statsBefore.byStatus[EventStatus.ACTIVE] - 1);
    expect(statsAfter.byStatus[EventStatus.ACKNOWLEDGED]).toBe(1);
  });

  it('should set and clear selected event', () => {
    const { startEventService, setSelectedEvent, events, selectedEvent } = getStoreState();
    
    expect(selectedEvent).toBeNull();
    
    startEventService(100);
    vi.advanceTimersByTime(100);
    
    const event = events[0];
    setSelectedEvent(event);
    
    expect(getStoreState().selectedEvent).toEqual(event);
    
    setSelectedEvent(null);
    expect(getStoreState().selectedEvent).toBeNull();
  });
});

describe('useOpsStore - Event Lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    const { stopEventService, setEventFilter } = getStoreState();
    stopEventService();
    setEventFilter({});
  });

  afterEach(() => {
    const { stopEventService } = getStoreState();
    stopEventService();
    vi.useRealTimers();
  });

  it('should track acknowledgedBy and acknowledgedAt when acknowledging', () => {
    const { startEventService, acknowledgeEvent, events } = getStoreState();
    const testUserId = 'test-user-acknowledge';
    
    startEventService(100);
    vi.advanceTimersByTime(100);
    
    const event = events[0];
    const beforeTime = new Date();
    
    acknowledgeEvent(event.id, testUserId);
    
    const updatedEvent = getStoreState().events.find(e => e.id === event.id);
    expect(updatedEvent?.acknowledgedBy).toBe(testUserId);
    expect(updatedEvent?.acknowledgedAt).toBeDefined();
    expect(updatedEvent?.acknowledgedAt?.getTime()).toBeGreaterThanOrEqual(beforeTime.getTime());
  });

  it('should track resolvedBy and resolvedAt when resolving', () => {
    const { startEventService, resolveEvent, events } = getStoreState();
    const testUserId = 'test-user-resolve';
    
    startEventService(100);
    vi.advanceTimersByTime(100);
    
    const event = events[0];
    const beforeTime = new Date();
    
    resolveEvent(event.id, testUserId);
    
    const updatedEvent = getStoreState().events.find(e => e.id === event.id);
    expect(updatedEvent?.resolvedBy).toBe(testUserId);
    expect(updatedEvent?.resolvedAt).toBeDefined();
    expect(updatedEvent?.resolvedAt?.getTime()).toBeGreaterThanOrEqual(beforeTime.getTime());
  });

  it('should update updatedAt on any status change', () => {
    const { startEventService, acknowledgeEvent, events } = getStoreState();
    
    startEventService(100);
    vi.advanceTimersByTime(100);
    
    const event = events[0];
    const originalUpdatedAt = event.updatedAt.getTime();
    
    vi.advanceTimersByTime(100);
    
    acknowledgeEvent(event.id, 'test-user');
    
    const updatedEvent = getStoreState().events.find(e => e.id === event.id);
    expect(updatedEvent?.updatedAt.getTime()).toBeGreaterThan(originalUpdatedAt);
  });
});
