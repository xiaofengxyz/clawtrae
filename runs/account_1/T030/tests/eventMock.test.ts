import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  generateMockEvent,
  generateMockEvents,
  filterEvents,
  calculateStats,
  MockEventService,
} from '../src/mocks/eventMock';
import { EventType, EventPriority, EventStatus, EventFilter } from '../src/types/events';

describe('generateMockEvent', () => {
  it('should generate a valid event', () => {
    const event = generateMockEvent();
    expect(event).toBeDefined();
    expect(event.id).toBeTruthy();
    expect(event.type).toBeDefined();
    expect(event.priority).toBeDefined();
    expect(event.status).toBe(EventStatus.ACTIVE);
    expect(event.createdAt).toBeInstanceOf(Date);
    expect(event.updatedAt).toBeInstanceOf(Date);
  });

  it('should generate delayed order event when specified', () => {
    const event = generateMockEvent(EventType.DELAYED_ORDER);
    expect(event.type).toBe(EventType.DELAYED_ORDER);
    expect('orderId' in event).toBe(true);
    expect('orderNumber' in event).toBe(true);
    expect('customerName' in event).toBe(true);
    expect('delayMinutes' in event).toBe(true);
  });

  it('should generate inventory alert event when specified', () => {
    const event = generateMockEvent(EventType.INVENTORY_ALERT);
    expect(event.type).toBe(EventType.INVENTORY_ALERT);
    expect('sku' in event).toBe(true);
    expect('productName' in event).toBe(true);
    expect('currentStock' in event).toBe(true);
    expect('threshold' in event).toBe(true);
  });

  it('should generate cs escalation event when specified', () => {
    const event = generateMockEvent(EventType.CS_ESCALATION);
    expect(event.type).toBe(EventType.CS_ESCALATION);
    expect('ticketId' in event).toBe(true);
    expect('ticketNumber' in event).toBe(true);
    expect('customerName' in event).toBe(true);
    expect('escalationReason' in event).toBe(true);
  });
});

describe('generateMockEvents', () => {
  it('should generate specified number of events', () => {
    const count = 10;
    const events = generateMockEvents(count);
    expect(events).toHaveLength(count);
    events.forEach((event) => {
      expect(event.id).toBeTruthy();
      expect(event.type).toBeDefined();
    });
  });

  it('should generate empty array when count is 0', () => {
    const events = generateMockEvents(0);
    expect(events).toHaveLength(0);
  });
});

describe('filterEvents', () => {
  const events = generateMockEvents(10);

  it('should return all events when no filter is provided', () => {
    const filtered = filterEvents(events);
    expect(filtered).toHaveLength(events.length);
  });

  it('should filter by event type', () => {
    const filter: EventFilter = {
      types: [EventType.DELAYED_ORDER],
    };
    const filtered = filterEvents(events, filter);
    filtered.forEach((event) => {
      expect(event.type).toBe(EventType.DELAYED_ORDER);
    });
  });

  it('should filter by priority', () => {
    const filter: EventFilter = {
      priorities: [EventPriority.HIGH, EventPriority.CRITICAL],
    };
    const filtered = filterEvents(events, filter);
    filtered.forEach((event) => {
      expect([EventPriority.HIGH, EventPriority.CRITICAL]).toContain(event.priority);
    });
  });

  it('should filter by status', () => {
    const filter: EventFilter = {
      statuses: [EventStatus.ACTIVE],
    };
    const filtered = filterEvents(events, filter);
    filtered.forEach((event) => {
      expect(event.status).toBe(EventStatus.ACTIVE);
    });
  });

  it('should filter by search term', () => {
    const eventsWithKnownContent = [
      {
        ...generateMockEvent(EventType.DELAYED_ORDER),
        customerName: 'TestCustomer123',
      },
      generateMockEvent(EventType.INVENTORY_ALERT),
    ];

    const filter: EventFilter = {
      searchTerm: 'testcustomer123',
    };
    const filtered = filterEvents(eventsWithKnownContent as any, filter);
    expect(filtered).toHaveLength(1);
    expect(filtered[0].type).toBe(EventType.DELAYED_ORDER);
  });

  it('should return empty array when no events match filter', () => {
    const filter: EventFilter = {
      types: [EventType.DELAYED_ORDER],
      searchTerm: 'nonexistentuniqueterm12345',
    };
    const filtered = filterEvents(events, filter);
    expect(filtered).toHaveLength(0);
  });
});

describe('calculateStats', () => {
  it('should calculate correct stats for events', () => {
    const events = generateMockEvents(10);
    const stats = calculateStats(events);

    expect(stats.total).toBe(events.length);
    expect(stats.byType).toBeDefined();
    expect(stats.byPriority).toBeDefined();
    expect(stats.byStatus).toBeDefined();
    expect(stats.newToday).toBeDefined();
    expect(stats.resolvedToday).toBeDefined();

    const totalByType = Object.values(stats.byType).reduce((a, b) => a + b, 0);
    expect(totalByType).toBe(events.length);

    const totalByPriority = Object.values(stats.byPriority).reduce((a, b) => a + b, 0);
    expect(totalByPriority).toBe(events.length);

    const totalByStatus = Object.values(stats.byStatus).reduce((a, b) => a + b, 0);
    expect(totalByStatus).toBe(events.length);
  });

  it('should calculate average resolution time for resolved events', () => {
    const now = new Date();
    const events = [
      {
        ...generateMockEvent(),
        status: EventStatus.RESOLVED,
        resolvedAt: new Date(now.getTime() - 60 * 60 * 1000),
        createdAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
      },
    ];

    const stats = calculateStats(events as any);
    expect(stats.avgResolutionTimeMinutes).toBeDefined();
    expect(stats.avgResolutionTimeMinutes).toBeGreaterThan(0);
  });

  it('should return default stats for empty events', () => {
    const stats = calculateStats([]);
    expect(stats.total).toBe(0);
    expect(stats.newToday).toBe(0);
    expect(stats.resolvedToday).toBe(0);
    expect(stats.avgResolutionTimeMinutes).toBeUndefined();
  });
});

describe('MockEventService', () => {
  let service: MockEventService;

  beforeEach(() => {
    service = new MockEventService(5);
  });

  afterEach(() => {
    service.stop();
  });

  it('should initialize with specified number of events', () => {
    const events = service.getEvents();
    expect(events).toHaveLength(5);
  });

  it('should start and stop the service', () => {
    expect(service.getIsRunning()).toBe(false);
    
    service.start(100);
    expect(service.getIsRunning()).toBe(true);
    
    service.stop();
    expect(service.getIsRunning()).toBe(false);
  });

  it('should subscribe to events and receive updates', () => {
    const mockCallback = vi.fn();
    const unsubscribe = service.subscribe(mockCallback);

    expect(mockCallback).toHaveBeenCalledTimes(1);
    expect(mockCallback).toHaveBeenCalledWith(expect.arrayContaining([]));

    service.start(50);
    vi.advanceTimersByTime(100);
    expect(mockCallback).toHaveBeenCalledTimes(2);

    service.stop();
    unsubscribe();
  });

  it('should acknowledge an active event', () => {
    const events = service.getEvents();
    const event = events[0];
    const userId = 'test-user-123';

    const result = service.acknowledgeEvent(event.id, userId);
    expect(result).toBe(true);

    const updatedEvent = service.getEventById(event.id);
    expect(updatedEvent?.status).toBe(EventStatus.ACKNOWLEDGED);
    expect(updatedEvent?.acknowledgedBy).toBe(userId);
    expect(updatedEvent?.acknowledgedAt).toBeDefined();
  });

  it('should resolve an event', () => {
    const events = service.getEvents();
    const event = events[0];
    const userId = 'test-user-456';

    const result = service.resolveEvent(event.id, userId);
    expect(result).toBe(true);

    const updatedEvent = service.getEventById(event.id);
    expect(updatedEvent?.status).toBe(EventStatus.RESOLVED);
    expect(updatedEvent?.resolvedBy).toBe(userId);
    expect(updatedEvent?.resolvedAt).toBeDefined();
  });

  it('should dismiss an event', () => {
    const events = service.getEvents();
    const event = events[0];
    const userId = 'test-user-789';

    const result = service.dismissEvent(event.id, userId);
    expect(result).toBe(true);

    const updatedEvent = service.getEventById(event.id);
    expect(updatedEvent?.status).toBe(EventStatus.DISMISSED);
  });

  it('should return false when acknowledging non-existent event', () => {
    const result = service.acknowledgeEvent('non-existent-id', 'user-123');
    expect(result).toBe(false);
  });

  it('should return false when resolving already dismissed event', () => {
    const events = service.getEvents();
    const event = events[0];
    
    service.dismissEvent(event.id, 'user-1');
    const result = service.resolveEvent(event.id, 'user-2');
    expect(result).toBe(false);
  });

  it('should get event by id', () => {
    const events = service.getEvents();
    const event = events[0];
    
    const foundEvent = service.getEventById(event.id);
    expect(foundEvent).toBeDefined();
    expect(foundEvent?.id).toBe(event.id);
  });

  it('should return undefined for non-existent event id', () => {
    const foundEvent = service.getEventById('non-existent-id-12345');
    expect(foundEvent).toBeUndefined();
  });

  it('should get stats', () => {
    const stats = service.getStats();
    expect(stats.total).toBe(5);
    expect(stats.byType).toBeDefined();
    expect(stats.byPriority).toBeDefined();
    expect(stats.byStatus).toBeDefined();
  });
});
