import React from 'react';

interface EmptyStateProps {
  message?: string;
  icon?: string;
}

export function EmptyState({ message = '暂无任务', icon = '📋' }: EmptyStateProps) {
  return (
    <div className="empty-state" role="status" aria-live="polite">
      <div className="empty-state-icon" aria-hidden="true">{icon}</div>
      <p className="empty-state-message">{message}</p>
      <p className="empty-state-hint">拖拽任务到这里或点击添加任务</p>
    </div>
  );
}
