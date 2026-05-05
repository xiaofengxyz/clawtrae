import React from 'react';
import { useDashboardStore, type NotificationType } from '../state/useDashboardStore';

const notificationStyles: Record<NotificationType, string> = {
  success: 'bg-green-50 border-green-400 text-green-800',
  error: 'bg-red-50 border-red-400 text-red-800',
  info: 'bg-blue-50 border-blue-400 text-blue-800',
  warning: 'bg-yellow-50 border-yellow-400 text-yellow-800',
};

const notificationIcons: Record<NotificationType, string> = {
  success: '✓',
  error: '✕',
  info: 'ℹ',
  warning: '⚠',
};

export function NotificationContainer() {
  const { notifications, removeNotification } = useDashboardStore((state) => ({
    notifications: state.notifications,
    removeNotification: state.removeNotification,
  }));

  if (notifications.length === 0) {
    return null;
  }

  return (
    <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
      {notifications.map((notification) => (
        <div
          key={notification.id}
          className={`flex items-start gap-3 p-4 border rounded-lg shadow-lg ${notificationStyles[notification.type]}`}
          role="alert"
        >
          <span className="flex-shrink-0 text-lg">
            {notificationIcons[notification.type]}
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium">{notification.message}</p>
          </div>
          <button
            onClick={() => removeNotification(notification.id)}
            className="flex-shrink-0 p-1 hover:opacity-70 transition-opacity"
            aria-label="关闭通知"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
