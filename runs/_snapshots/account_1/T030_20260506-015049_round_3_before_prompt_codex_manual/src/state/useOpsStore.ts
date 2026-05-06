import { create } from "zustand";
import { Event, EventFilter, EventStats, EventType, EventPriority, EventStatus } from "../types/events";
import { MockEventService } from "../mocks/eventMock";

type State = {
  selectedTask: string | null;
  filters: Record<string, string>;
  setSelectedTask: (id: string | null) => void;
  setFilter: (key: string, value: string) => void;

  events: Event[];
  eventStats: EventStats | null;
  eventFilter: EventFilter;
  selectedEvent: Event | null;
  isEventServiceRunning: boolean;

  setEvents: (events: Event[]) => void;
  setEventStats: (stats: EventStats | null) => void;
  setEventFilter: (filter: Partial<EventFilter>) => void;
  setSelectedEvent: (event: Event | null) => void;
  acknowledgeEvent: (id: string, userId: string) => boolean;
  resolveEvent: (id: string, userId: string) => boolean;
  dismissEvent: (id: string, userId: string) => boolean;
  startEventService: (refreshIntervalMs?: number) => void;
  stopEventService: () => void;
};

let mockEventService: MockEventService | null = null;
let eventUnsubscribe: (() => void) | null = null;

const createEventService = (): MockEventService => {
  if (!mockEventService) {
    mockEventService = new MockEventService(20);
  }
  return mockEventService;
};

const cleanupSubscription = () => {
  if (eventUnsubscribe) {
    eventUnsubscribe();
    eventUnsubscribe = null;
  }
};

const getDefaultEventStats = (): EventStats => ({
  total: 0,
  byType: {
    [EventType.DELAYED_ORDER]: 0,
    [EventType.INVENTORY_ALERT]: 0,
    [EventType.CS_ESCALATION]: 0,
  },
  byPriority: {
    [EventPriority.LOW]: 0,
    [EventPriority.MEDIUM]: 0,
    [EventPriority.HIGH]: 0,
    [EventPriority.CRITICAL]: 0,
  },
  byStatus: {
    [EventStatus.ACTIVE]: 0,
    [EventStatus.ACKNOWLEDGED]: 0,
    [EventStatus.RESOLVED]: 0,
    [EventStatus.DISMISSED]: 0,
  },
  newToday: 0,
  resolvedToday: 0,
});

export const useOpsStore = create<State>((set, get) => ({
  selectedTask: null,
  filters: {},
  setSelectedTask: (id) => set({ selectedTask: id }),
  setFilter: (key, value) =>
    set((state) => ({ filters: { ...state.filters, [key]: value } })),

  events: [],
  eventStats: getDefaultEventStats(),
  eventFilter: {},
  selectedEvent: null,
  isEventServiceRunning: false,

  setEvents: (events) => set({ events }),
  setEventStats: (stats) => set({ eventStats: stats }),
  setEventFilter: (filter) => {
    const service = createEventService();
    set((state) => {
      const newFilter = { ...state.eventFilter, ...filter };
      return { eventFilter: newFilter };
    });
    if (service.getIsRunning()) {
      const newFilter = get().eventFilter;
      set({
        events: service.getEvents(newFilter),
      });
    }
  },
  setSelectedEvent: (event) => set({ selectedEvent: event }),

  acknowledgeEvent: (id, userId) => {
    const service = createEventService();
    const success = service.acknowledgeEvent(id, userId);
    if (success) {
      set({
        events: service.getEvents(get().eventFilter),
        eventStats: service.getStats(),
      });
    }
    return success;
  },

  resolveEvent: (id, userId) => {
    const service = createEventService();
    const success = service.resolveEvent(id, userId);
    if (success) {
      set({
        events: service.getEvents(get().eventFilter),
        eventStats: service.getStats(),
      });
    }
    return success;
  },

  dismissEvent: (id, userId) => {
    const service = createEventService();
    const success = service.dismissEvent(id, userId);
    if (success) {
      set({
        events: service.getEvents(get().eventFilter),
        eventStats: service.getStats(),
      });
    }
    return success;
  },

  startEventService: (refreshIntervalMs) => {
    const service = createEventService();
    
    cleanupSubscription();

    if (service.getIsRunning()) {
      eventUnsubscribe = service.subscribe((events) => {
        const currentFilter = get().eventFilter;
        set({
          events: service.getEvents(currentFilter),
          eventStats: service.getStats(),
        });
      });
      return;
    }

    service.start(refreshIntervalMs);
    eventUnsubscribe = service.subscribe((events) => {
      const currentFilter = get().eventFilter;
      set({
        events: service.getEvents(currentFilter),
        eventStats: service.getStats(),
        isEventServiceRunning: service.getIsRunning(),
      });
    });

    set({
      isEventServiceRunning: service.getIsRunning(),
      events: service.getEvents(get().eventFilter),
      eventStats: service.getStats(),
    });
  },

  stopEventService: () => {
    const service = createEventService();
    cleanupSubscription();
    service.stop();
    set({ isEventServiceRunning: service.getIsRunning() });
  },
}));
