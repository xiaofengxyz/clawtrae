import { create } from 'zustand';
import { Id, ProcessingStatus, BatchOperationResult } from '../types';

export interface UIState {
  sidebarOpen: boolean;
  currentView: 'dashboard' | 'transactions' | 'differences' | 'groups' | 'rules' | 'settings';
  isLoading: boolean;
  loadingMessage: string;
  isError: boolean;
  errorMessage: string;
  notification: {
    id: string;
    type: 'success' | 'error' | 'warning' | 'info';
    title: string;
    message?: string;
    autoClose?: boolean;
  } | null;
  batchOperation: {
    isRunning: boolean;
    status: ProcessingStatus;
    result?: BatchOperationResult;
    progress: {
      total: number;
      current: number;
    };
  } | null;
}

export interface UIActions {
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  setCurrentView: (view: UIState['currentView']) => void;
  
  startLoading: (message?: string) => void;
  stopLoading: () => void;
  
  showError: (message: string) => void;
  clearError: () => void;
  
  showNotification: (notification: Omit<UIState['notification'], 'id'>) => void;
  hideNotification: () => void;
  
  startBatchOperation: (total: number) => void;
  updateBatchProgress: (current: number) => void;
  completeBatchOperation: (result: BatchOperationResult) => void;
  failBatchOperation: () => void;
  clearBatchOperation: () => void;
}

const generateNotificationId = () => `notif_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

const initialUIState: UIState = {
  sidebarOpen: true,
  currentView: 'dashboard',
  isLoading: false,
  loadingMessage: '',
  isError: false,
  errorMessage: '',
  notification: null,
  batchOperation: null,
};

export const useUIStore = create<UIState & UIActions>((set, get) => ({
  ...initialUIState,
  
  toggleSidebar: () =>
    set((state) => ({ sidebarOpen: !state.sidebarOpen })),
  
  setSidebarOpen: (open) =>
    set({ sidebarOpen: open }),
  
  setCurrentView: (view) =>
    set({ currentView: view }),
  
  startLoading: (message = '加载中...') =>
    set({ isLoading: true, loadingMessage: message }),
  
  stopLoading: () =>
    set({ isLoading: false, loadingMessage: '' }),
  
  showError: (message) =>
    set({ isError: true, errorMessage: message }),
  
  clearError: () =>
    set({ isError: false, errorMessage: '' }),
  
  showNotification: (notification) => {
    const id = generateNotificationId();
    set({
      notification: {
        ...notification,
        id,
        autoClose: notification.autoClose ?? true,
      },
    });
    
    if (notification.autoClose !== false) {
      setTimeout(() => {
        const current = get().notification;
        if (current?.id === id) {
          set({ notification: null });
        }
      }, 5000);
    }
  },
  
  hideNotification: () =>
    set({ notification: null }),
  
  startBatchOperation: (total) =>
    set({
      batchOperation: {
        isRunning: true,
        status: 'processing',
        progress: { total, current: 0 },
      },
    }),
  
  updateBatchProgress: (current) =>
    set((state) => ({
      batchOperation: state.batchOperation
        ? {
            ...state.batchOperation,
            progress: {
              ...state.batchOperation.progress,
              current,
            },
          }
        : null,
    })),
  
  completeBatchOperation: (result) =>
    set((state) => ({
      batchOperation: state.batchOperation
        ? {
            ...state.batchOperation,
            isRunning: false,
            status: 'completed',
            result,
            progress: {
              ...state.batchOperation.progress,
              current: result.processed,
            },
          }
        : null,
    })),
  
  failBatchOperation: () =>
    set((state) => ({
      batchOperation: state.batchOperation
        ? {
            ...state.batchOperation,
            isRunning: false,
            status: 'failed',
          }
        : null,
    })),
  
  clearBatchOperation: () =>
    set({ batchOperation: null }),
}));
