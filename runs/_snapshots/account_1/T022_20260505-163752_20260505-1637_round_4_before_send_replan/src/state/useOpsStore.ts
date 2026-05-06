import { create } from "zustand";
import { persist } from 'zustand/middleware';
import { DispatchOrder, Warehouse, Carrier, GroupByType, Notification, AuditEvent } from "../types";
import { mockDispatchOrders, mockWarehouses, mockCarriers, mockAuditEvents } from "../api/dispatch";

type State = {
  selectedTask: string | null;
  filters: Record<string, string>;
  setSelectedTask: (id: string | null) => void;
  setFilter: (key: string, value: string) => void;
  clearFilter: (key: string) => void;
  clearAllFilters: () => void;
  
  dispatchOrders: DispatchOrder[];
  warehouses: Warehouse[];
  carriers: Carrier[];
  loading: boolean;
  error: string | null;
  
  groupBy: GroupByType;
  searchQuery: string;
  selectedOrder: DispatchOrder | null;
  
  notifications: Notification[];
  auditEvents: AuditEvent[];
  
  isDragging: boolean;
  draggedOrder: DispatchOrder | null;
  dragSourceGroupId: string | null;
  
  setDispatchOrders: (orders: DispatchOrder[]) => void;
  setWarehouses: (warehouses: Warehouse[]) => void;
  setCarriers: (carriers: Carrier[]) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  
  setGroupBy: (type: GroupByType) => void;
  setSearchQuery: (query: string) => void;
  setSelectedOrder: (order: DispatchOrder | null) => void;
  
  addNotification: (notification: Omit<Notification, 'id' | 'timestamp' | 'read'>) => void;
  removeNotification: (id: string) => void;
  markNotificationAsRead: (id: string) => void;
  clearAllNotifications: () => void;
  
  setAuditEvents: (events: AuditEvent[]) => void;
  addAuditEvent: (event: Omit<AuditEvent, 'id'>) => void;
  
  startDrag: (order: DispatchOrder, sourceGroupId: string) => void;
  endDrag: () => void;
  updateOrderCarrier: (orderId: string, carrierId: string, carrierName: string) => void;
  
  initializeMockData: () => void;
};

const initialState = {
  selectedTask: null,
  filters: {},
  dispatchOrders: [],
  warehouses: [],
  carriers: [],
  loading: false,
  error: null,
  groupBy: 'carrier' as GroupByType,
  searchQuery: '',
  selectedOrder: null,
  notifications: [],
  auditEvents: [],
  isDragging: false,
  draggedOrder: null,
  dragSourceGroupId: null,
};

export const useOpsStore = create<State>()(
  persist(
    (set, get) => ({
      ...initialState,
      
      setSelectedTask: (id) => set({ selectedTask: id }),
      
      setFilter: (key, value) =>
        set((state) => ({ filters: { ...state.filters, [key]: value } })),
      
      clearFilter: (key) =>
        set((state) => {
          const newFilters = { ...state.filters };
          delete newFilters[key];
          return { filters: newFilters };
        }),
      
      clearAllFilters: () => set({ filters: {} }),
      
      setDispatchOrders: (orders) => set({ dispatchOrders: orders }),
      setWarehouses: (warehouses) => set({ warehouses }),
      setCarriers: (carriers) => set({ carriers }),
      setLoading: (loading) => set({ loading }),
      setError: (error) => set({ error }),
      
      setGroupBy: (type) => set({ groupBy: type }),
      setSearchQuery: (query) => set({ searchQuery: query }),
      setSelectedOrder: (order) => set({ selectedOrder: order }),
      
      addNotification: (notification) => {
        const newNotification: Notification = {
          ...notification,
          id: `notif-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          timestamp: Date.now(),
          read: false,
        };
        set((state) => ({
          notifications: [newNotification, ...state.notifications],
        }));
      },
      
      removeNotification: (id) => {
        set((state) => ({
          notifications: state.notifications.filter((n) => n.id !== id),
        }));
      },
      
      markNotificationAsRead: (id) => {
        set((state) => ({
          notifications: state.notifications.map((n) =>
            n.id === id ? { ...n, read: true } : n
          ),
        }));
      },
      
      clearAllNotifications: () => {
        set({ notifications: [] });
      },
      
      setAuditEvents: (events) => set({ auditEvents: events }),
      
      addAuditEvent: (event) => {
        const newEvent: AuditEvent = {
          ...event,
          id: `audit-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        };
        set((state) => ({
          auditEvents: [newEvent, ...state.auditEvents],
        }));
      },
      
      startDrag: (order, sourceGroupId) => {
        set({
          isDragging: true,
          draggedOrder: order,
          dragSourceGroupId: sourceGroupId,
        });
      },
      
      endDrag: () => {
        set({
          isDragging: false,
          draggedOrder: null,
          dragSourceGroupId: null,
        });
      },
      
      updateOrderCarrier: (orderId, carrierId, carrierName) => {
        set((state) => ({
          dispatchOrders: state.dispatchOrders.map((order) =>
            order.id === orderId
              ? {
                  ...order,
                  carrierId,
                  carrierName,
                  updatedAt: new Date().toISOString(),
                }
              : order
          ),
        }));
      },
      
      initializeMockData: () => {
        set({
          dispatchOrders: mockDispatchOrders,
          warehouses: mockWarehouses,
          carriers: mockCarriers,
          auditEvents: mockAuditEvents,
        });
      },
    }),
    {
      name: 'ops-storage',
      partialize: (state) => ({
        filters: state.filters,
        groupBy: state.groupBy,
        searchQuery: state.searchQuery,
      }),
    }
  )
);
