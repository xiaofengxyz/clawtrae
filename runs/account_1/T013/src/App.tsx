import React, { useCallback, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragStartEvent,
  DragEndEvent,
  DragOverEvent,
} from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { useDashboardStore } from './state/useDashboardStore';
import { FilterBar } from './components/FilterBar';
import { Lane } from './components/Lane';
import { TaskCard } from './components/TaskCard';
import { ToastContainer } from './components/Toast';
import { apiService } from './api/client';
import { Task } from './types';

function App() {
  const {
    lanes,
    tasks,
    filters,
    moveTask,
    reorderTasks,
    checkWipLimit,
    getLaneTasks,
    getFilteredTasks,
    saveDragSnapshot,
    restoreDragSnapshot,
    clearDragSnapshot,
    isLoading,
    error,
    setError,
  } = useDashboardStore();

  const [activeId, setActiveId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Array<{ id: string; message: string; type: 'success' | 'error' | 'warning' }>>([]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'warning') => {
    const id = `toast-${Date.now()}`;
    setToasts((prev) => [...prev, { id, message, type }]);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const getLaneIdByTaskId = (taskId: string): string | undefined => {
    return lanes.find((lane) => lane.taskIds.includes(taskId))?.id;
  };

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const taskId = active.id as string;
    setActiveId(taskId);
    saveDragSnapshot(taskId);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;

    if (!over) return;

    const activeId = active.id as string;
    const overId = over.id as string;

    const activeLaneId = getLaneIdByTaskId(activeId);
    if (!activeLaneId) return;

    const activeLane = lanes.find((l) => l.id === activeLaneId);
    if (!activeLane) return;

    const overLaneId = getLaneIdByTaskId(overId) || (lanes.find((l) => l.id === overId)?.id);
    if (!overLaneId) return;

    if (activeLaneId !== overLaneId) {
      const overLane = lanes.find((l) => l.id === overLaneId);
      if (overLane && overLane.wipLimit !== undefined) {
        const currentTasks = getLaneTasks(overLaneId);
        const filteredActiveId = currentTasks.find((t) => t.id === activeId);
        const taskCount = filteredActiveId ? currentTasks.length - 1 : currentTasks.length;
        
        if (taskCount >= overLane.wipLimit) {
          return;
        }
      }
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);

    if (!over) {
      clearDragSnapshot();
      return;
    }

    const taskId = active.id as string;
    const overId = over.id as string;

    const activeLaneId = getLaneIdByTaskId(taskId);
    if (!activeLaneId) {
      clearDragSnapshot();
      return;
    }

    const activeLane = lanes.find((l) => l.id === activeLaneId);
    if (!activeLane) {
      clearDragSnapshot();
      return;
    }

    const overLaneId = getLaneIdByTaskId(overId) || (lanes.find((l) => l.id === overId)?.id);
    if (!overLaneId) {
      clearDragSnapshot();
      return;
    }

    if (activeLaneId === overLaneId) {
      const oldIndex = activeLane.taskIds.indexOf(taskId);
      const overIndex = activeLane.taskIds.indexOf(overId);

      if (oldIndex !== -1 && overIndex !== -1 && oldIndex !== overIndex) {
        reorderTasks(activeLaneId, oldIndex, overIndex);

        const result = await apiService.moveTask(taskId, activeLaneId, activeLaneId, overIndex);

        if (!result.success) {
          restoreDragSnapshot();
          showToast('任务顺序调整失败，已回滚', 'error');
        } else {
          showToast('任务顺序已调整', 'success');
          clearDragSnapshot();
        }
      } else {
        clearDragSnapshot();
      }
    } else {
      const overLane = lanes.find((l) => l.id === overLaneId);
      if (!overLane) {
        clearDragSnapshot();
        return;
      }

      const overLaneTasks = getLaneTasks(overLaneId);
      const overIndex = overId === overLaneId
        ? overLaneTasks.length
        : overLane.taskIds.indexOf(overId);

      const moveSuccess = moveTask(taskId, activeLaneId, overLaneId, overIndex);

      if (moveSuccess) {
        const result = await apiService.moveTask(taskId, activeLaneId, overLaneId, overIndex);

        if (!result.success) {
          restoreDragSnapshot();
          showToast(result.error || '任务移动失败，已回滚', 'error');
        } else {
          showToast(`任务已移动到 \"${overLane.title}\"`, 'success');
          clearDragSnapshot();
        }
      } else {
        showToast(`无法移动到 \"${overLane.title}\"：WIP限制已达到`, 'warning');
        clearDragSnapshot();
      }
    }
  };

  const activeTask = activeId ? tasks.find((task) => task.id === activeId) : null;
  const filteredTasks = getFilteredTasks();
  const hasFilteredTasks = filteredTasks.length > 0;
  const hasActiveFilters = 
    (filters?.searchText && filters.searchText.length > 0) ||
    (filters?.priority && filters.priority !== 'all') ||
    (filters?.assignee && filters.assignee !== 'all') ||
    (filters?.tags && filters.tags.length > 0);

  return (
    <div className="app">
      <header className="app-header">
        <h1 className="app-title">研发任务看板</h1>
        {isLoading && (
          <div className="loading-indicator" aria-live="polite">
            <span className="spinner"></span>
            <span>加载中...</span>
          </div>
        )}
      </header>

      <FilterBar onToast={showToast} />

      {error && (
        <div className="error-banner" role="alert" aria-live="assertive">
          <span className="error-icon">⚠️</span>
          <span className="error-message">{error}</span>
          <button 
            className="error-dismiss" 
            onClick={() => setError(null)}
            aria-label="关闭错误提示"
          >
            ✕
          </button>
        </div>
      )}

      <main className="dashboard">
        {!hasFilteredTasks && hasActiveFilters ? (
          <div className="global-empty-state" role="status" aria-live="polite">
            <div className="global-empty-icon">🔍</div>
            <h3 className="global-empty-title">没有找到匹配的任务</h3>
            <p className="global-empty-description">
              当前筛选条件没有匹配的任务，请尝试调整筛选条件
            </p>
            <button 
              className="global-empty-action"
              onClick={() => {
                const { resetFilters } = useDashboardStore.getState();
                resetFilters();
                showToast('筛选条件已重置', 'success');
              }}
            >
              清除所有筛选
            </button>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
          >
            <SortableContext items={lanes.map((l) => l.id)}>
              <div className="lanes-container">
                {lanes.map((lane) => {
                  const laneTasks = getLaneTasks(lane.id);
                  const { isOverLimit } = checkWipLimit(lane.id);

                  return (
                    <Lane
                      key={lane.id}
                      lane={lane}
                      tasks={laneTasks}
                      isOverLimit={isOverLimit}
                      onToast={showToast}
                    />
                  );
                })}
              </div>
            </SortableContext>

            <DragOverlay>
              {activeTask ? <TaskCard task={activeTask} isDragging /> : null}
            </DragOverlay>
          </DndContext>
        )}
      </main>

      <ToastContainer toasts={toasts} onRemoveToast={removeToast} />

      <style>{`
        * {
          margin: 0;
          padding: 0;
          box-sizing: border-box;
        }

        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
          background-color: #f5f7fa;
          color: #333;
        }

        .app {
          min-height: 100vh;
          display: flex;
          flex-direction: column;
        }

        .app-header {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          padding: 20px 30px;
          box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
        }

        .app-title {
          color: white;
          font-size: 28px;
          font-weight: 600;
        }

        .filter-bar {
          background-color: white;
          padding: 20px 30px;
          display: flex;
          flex-wrap: wrap;
          gap: 20px;
          align-items: center;
          box-shadow: 0 2px 4px rgba(0, 0, 0, 0.05);
          border-bottom: 1px solid #e0e0e0;
        }

        .filter-section {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .filter-section label {
          font-size: 12px;
          font-weight: 500;
          color: #666;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .filter-input {
          padding: 10px 14px;
          border: 1px solid #ddd;
          border-radius: 6px;
          font-size: 14px;
          min-width: 250px;
          transition: border-color 0.2s, box-shadow 0.2s;
        }

        .filter-input:focus {
          outline: none;
          border-color: #667eea;
          box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.1);
        }

        .filter-select {
          padding: 10px 14px;
          border: 1px solid #ddd;
          border-radius: 6px;
          font-size: 14px;
          min-width: 140px;
          background-color: white;
          cursor: pointer;
          transition: border-color 0.2s;
        }

        .filter-select:focus {
          outline: none;
          border-color: #667eea;
        }

        .tag-filters {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }

        .tag-filter {
          padding: 6px 12px;
          border: 1px solid #ddd;
          border-radius: 16px;
          background-color: white;
          font-size: 12px;
          cursor: pointer;
          transition: all 0.2s;
        }

        .tag-filter:hover {
          background-color: #f5f7fa;
          border-color: #667eea;
        }

        .tag-filter.active {
          background-color: #667eea;
          color: white;
          border-color: #667eea;
        }

        .reset-btn {
          padding: 10px 20px;
          background-color: #f5f7fa;
          border: 1px solid #ddd;
          border-radius: 6px;
          font-size: 14px;
          font-weight: 500;
          cursor: pointer;
          transition: all 0.2s;
          margin-top: auto;
        }

        .reset-btn:hover {
          background-color: #e9ecef;
        }

        .dashboard {
          flex: 1;
          padding: 20px;
          overflow-x: auto;
        }

        .lanes-container {
          display: flex;
          gap: 20px;
          min-width: min-content;
        }

        .lane {
          background-color: #ebecf0;
          border-radius: 8px;
          min-width: 300px;
          max-width: 300px;
          display: flex;
          flex-direction: column;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
          transition: box-shadow 0.2s, transform 0.2s;
        }

        .lane:hover {
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
        }

        .lane.drop-over {
          background-color: #d4d7de;
          box-shadow: 0 0 0 2px #667eea;
        }

        .lane.wip-over-limit {
          border: 2px solid #ef4444;
        }

        .lane-header {
          padding: 16px;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .lane-title {
          font-size: 16px;
          font-weight: 600;
          color: #333;
        }

        .lane-stats {
          display: flex;
          align-items: center;
          gap: 4px;
          font-size: 14px;
        }

        .task-count {
          background-color: #667eea;
          color: white;
          padding: 2px 8px;
          border-radius: 10px;
          font-weight: 600;
          font-size: 12px;
        }

        .wip-limit {
          color: #666;
          font-size: 12px;
        }

        .wip-limit.over-limit {
          color: #ef4444;
          font-weight: 600;
        }

        .wip-warning {
          background-color: #fef2f2;
          border: 1px solid #fecaca;
          border-radius: 4px;
          padding: 8px 12px;
          margin: 0 16px 8px;
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 12px;
          color: #dc2626;
        }

        .warning-icon {
          font-size: 14px;
        }

        .tasks-container {
          padding: 0 16px 16px;
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 12px;
          min-height: 40px;
        }

        .task-card {
          background-color: white;
          border-radius: 6px;
          padding: 12px;
          cursor: pointer;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
          transition: box-shadow 0.2s, transform 0.2s;
        }

        .task-card:hover {
          box-shadow: 0 3px 8px rgba(0, 0, 0, 0.15);
          transform: translateY(-1px);
        }

        .task-card.selected {
          box-shadow: 0 0 0 2px #667eea;
        }

        .task-card.dragging {
          opacity: 0.5;
          cursor: grabbing;
        }

        .task-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 8px;
          margin-bottom: 8px;
        }

        .task-title {
          font-size: 14px;
          font-weight: 500;
          color: #333;
          line-height: 1.4;
          flex: 1;
        }

        .priority-badge {
          font-size: 10px;
          padding: 2px 6px;
          border-radius: 4px;
          font-weight: 600;
          border: 1px solid;
          white-space: nowrap;
        }

        .task-description {
          font-size: 12px;
          color: #666;
          line-height: 1.5;
          margin-bottom: 12px;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }

        .task-footer {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 8px;
        }

        .task-assignee {
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .assignee-avatar {
          width: 24px;
          height: 24px;
          border-radius: 50%;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          font-size: 12px;
          font-weight: 600;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .assignee-name {
          font-size: 12px;
          color: #666;
        }

        .task-tags {
          display: flex;
          gap: 4px;
          flex-wrap: wrap;
        }

        .task-tag {
          font-size: 10px;
          padding: 2px 6px;
          background-color: #f0f2f5;
          color: #666;
          border-radius: 4px;
        }

        .lane-footer {
          padding: 12px 16px 16px;
        }

        .add-task-btn {
          width: 100%;
          padding: 10px;
          background-color: transparent;
          border: 2px dashed #c0c4cc;
          border-radius: 6px;
          font-size: 14px;
          color: #909399;
          cursor: pointer;
          transition: all 0.2s;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
        }

        .add-task-btn:hover {
          border-color: #667eea;
          color: #667eea;
          background-color: rgba(102, 126, 234, 0.05);
        }

        .add-task-btn span:first-child {
          font-size: 18px;
          font-weight: 300;
        }

        .toast-container {
          position: fixed;
          top: 20px;
          right: 20px;
          z-index: 1000;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .toast {
          padding: 14px 20px;
          border-radius: 8px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 280px;
          animation: slideIn 0.3s ease-out;
        }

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

        .toast-icon {
          font-size: 18px;
          font-weight: 600;
        }

        .toast-message {
          flex: 1;
          font-size: 14px;
          font-weight: 500;
        }

        .toast-close {
          background: none;
          border: none;
          font-size: 16px;
          cursor: pointer;
          opacity: 0.8;
          transition: opacity 0.2s;
          padding: 0 4px;
        }

        .toast-close:hover {
          opacity: 1;
        }

        .empty-state {
          padding: 24px 16px;
          text-align: center;
          color: #909399;
          border: 2px dashed #e4e7ed;
          border-radius: 8px;
          background-color: rgba(255, 255, 255, 0.5);
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .empty-state-icon {
          font-size: 32px;
          margin-bottom: 4px;
        }

        .empty-state-message {
          font-size: 14px;
          font-weight: 500;
          color: #606266;
        }

        .empty-state-hint {
          font-size: 12px;
          color: #909399;
          margin-top: 4px;
        }

        .loading-indicator {
          display: flex;
          align-items: center;
          gap: 8px;
          color: white;
          font-size: 14px;
        }

        .spinner {
          width: 16px;
          height: 16px;
          border: 2px solid rgba(255, 255, 255, 0.3);
          border-top-color: white;
          border-radius: 50%;
          animation: spin 0.8s linear infinite;
        }

        @keyframes spin {
          to {
            transform: rotate(360deg);
          }
        }

        .error-banner {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 12px 20px;
          background-color: #fef2f2;
          border-bottom: 1px solid #fecaca;
          color: #dc2626;
        }

        .error-icon {
          font-size: 18px;
        }

        .error-message {
          flex: 1;
          font-size: 14px;
        }

        .error-dismiss {
          background: none;
          border: none;
          color: #dc2626;
          font-size: 18px;
          cursor: pointer;
          padding: 4px;
          opacity: 0.7;
          transition: opacity 0.2s;
        }

        .error-dismiss:hover {
          opacity: 1;
        }

        .global-empty-state {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 60px 20px;
          text-align: center;
          min-height: 400px;
        }

        .global-empty-icon {
          font-size: 64px;
          margin-bottom: 16px;
        }

        .global-empty-title {
          font-size: 20px;
          font-weight: 600;
          color: #333;
          margin-bottom: 8px;
        }

        .global-empty-description {
          font-size: 14px;
          color: #666;
          margin-bottom: 24px;
          max-width: 400px;
        }

        .global-empty-action {
          padding: 10px 24px;
          background-color: #667eea;
          color: white;
          border: none;
          border-radius: 6px;
          font-size: 14px;
          font-weight: 500;
          cursor: pointer;
          transition: background-color 0.2s;
        }

        .global-empty-action:hover {
          background-color: #5a67d8;
        }
      `}</style>
    </div>
  );
}

export default App;
