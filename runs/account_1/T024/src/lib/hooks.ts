'use client';

import { useState, useCallback } from 'react';

export type ToastMessage = {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
};

export function useToast() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback((type: ToastMessage['type'], message: string) => {
    const id = Date.now().toString();
    setToasts(prev => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3000);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  return {
    toasts,
    addToast,
    removeToast,
    success: (message: string) => addToast('success', message),
    error: (message: string) => addToast('error', message),
    warning: (message: string) => addToast('warning', message),
    info: (message: string) => addToast('info', message),
  };
}

export type AsyncState<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
};

export function useAsyncState<T>() {
  const [state, setState] = useState<AsyncState<T>>({
    data: null,
    loading: false,
    error: null,
  });

  const execute = useCallback(async (asyncFn: () => Promise<T>) => {
    setState({ data: null, loading: true, error: null });
    try {
      const data = await asyncFn();
      setState({ data, loading: false, error: null });
      return data;
    } catch (err) {
      const error = err instanceof Error ? err.message : '操作失败';
      setState({ data: null, loading: false, error });
      throw err;
    }
  }, []);

  return { ...state, execute };
}

export function useFormState() {
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showMessage = useCallback((type: 'success' | 'error', text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 3000);
  }, []);

  const handleAction = useCallback(async <T>(
    action: () => Promise<{ success: boolean; error?: string; data?: T }>,
    successMessage?: string
  ): Promise<{ success: boolean; error?: string; data?: T }> => {
    setIsSaving(true);
    try {
      const result = await action();
      if (result.success) {
        if (successMessage) {
          showMessage('success', successMessage);
        }
      } else {
        showMessage('error', result.error || '操作失败');
      }
      return result;
    } catch (err) {
      const error = err instanceof Error ? err.message : '操作失败';
      showMessage('error', error);
      return { success: false, error };
    } finally {
      setIsSaving(false);
    }
  }, [showMessage]);

  return {
    isSaving,
    message,
    showMessage,
    handleAction,
  };
}
