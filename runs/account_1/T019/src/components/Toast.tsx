import React from 'react';
import { useDashboardStore } from '../state/useDashboardStore';
import { ToastMessage } from '../types';

const toastConfig: Record<ToastMessage['type'], { icon: string; bgColor: string; borderColor: string }> = {
  success: {
    icon: '✓',
    bgColor: '#d1fae5',
    borderColor: '#10b981',
  },
  error: {
    icon: '✕',
    bgColor: '#fee2e2',
    borderColor: '#ef4444',
  },
  info: {
    icon: 'ℹ',
    bgColor: '#dbeafe',
    borderColor: '#3b82f6',
  },
  warning: {
    icon: '⚠',
    bgColor: '#fef3c7',
    borderColor: '#f59e0b',
  },
};

const getToastStyles = (type: ToastMessage['type']) => {
  const config = toastConfig[type];
  return {
    container: {
      backgroundColor: config.bgColor,
      borderLeft: `4px solid ${config.borderColor}`,
    },
    icon: {
      color: config.borderColor,
    },
  };
};

export function Toast() {
  const { toasts, removeToast } = useDashboardStore();

  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      style={{
        position: 'fixed',
        top: '1rem',
        right: '1rem',
        zIndex: 2000,
        display: 'flex',
        flexDirection: 'column',
        gap: '0.5rem',
        maxWidth: '400px',
      }}
    >
      {toasts.map((toast) => {
        const styles = getToastStyles(toast.type);
        const config = toastConfig[toast.type];

        return (
          <div
            key={toast.id}
            style={{
              ...styles.container,
              display: 'flex',
              alignItems: 'flex-start',
              gap: '0.75rem',
              padding: '0.875rem 1rem',
              borderRadius: '0.375rem',
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
              animation: 'slideIn 0.3s ease-out',
            }}
          >
            <span
              style={{
                ...styles.icon,
                fontSize: '1rem',
                fontWeight: 'bold',
                flexShrink: 0,
                marginTop: '0.0625rem',
              }}
            >
              {config.icon}
            </span>
            <span
              style={{
                flex: 1,
                fontSize: '0.875rem',
                color: '#374151',
                lineHeight: 1.5,
              }}
            >
              {toast.message}
            </span>
            <button
              onClick={() => removeToast(toast.id)}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                fontSize: '0.875rem',
                color: '#9ca3af',
                padding: '0.125rem',
                marginLeft: '0.5rem',
                flexShrink: 0,
                transition: 'color 0.2s',
              }}
              title="关闭"
            >
              ✕
            </button>
          </div>
        );
      })}

      <style>{`
        @keyframes slideIn {
          from {
            transform: translateX(100%);
            opacity: 0;
          }
          to {
            transform: translateX(0);
            opacity: 1;
          }
        }

        @keyframes spin {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }
      `}</style>
    </div>
  );
}
