import React from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { TaskCard } from './TaskCard';
import { useDashboardStore } from '../state/useDashboardStore';
import { Lane as LaneType, Task } from '../types';
import { EmptyState } from './EmptyState';

interface LaneProps {
  lane: LaneType;
  tasks: Task[];
  isOverLimit: boolean;
  onToast: (message: string, type: 'success' | 'error' | 'warning') => void;
}

export function Lane({ lane, tasks, isOverLimit, onToast }: LaneProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: lane.id,
    data: {
      type: 'lane',
      laneId: lane.id,
    },
  });

  const taskIds = tasks.map((task) => task.id);

  return (
    <div
      ref={setNodeRef}
      className={`lane ${isOver ? 'drop-over' : ''} ${isOverLimit ? 'wip-over-limit' : ''}`}
      style={{ borderTop: `3px solid ${lane.color || '#3b82f6'}` }}
    >
      <div className="lane-header">
        <h3 className="lane-title">{lane.title}</h3>
        <div className="lane-stats">
          <span className="task-count">{tasks.length}</span>
          {lane.wipLimit !== undefined && (
            <span className={`wip-limit ${isOverLimit ? 'over-limit' : ''}`}>
              / {lane.wipLimit}
            </span>
          )}
        </div>
      </div>

      {isOverLimit && (
        <div className="wip-warning">
          <span className="warning-icon">⚠️</span>
          <span>WIP限制已超出！请先处理其他任务。</span>
        </div>
      )}

      <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
        <div className="tasks-container">
          {tasks.length === 0 ? (
            <EmptyState />
          ) : (
            tasks.map((task) => (
              <TaskCard key={task.id} task={task} />
            ))
          )}
        </div>
      </SortableContext>

      <div className="lane-footer">
        <button className="add-task-btn">
          <span>+</span> 添加任务
        </button>
      </div>
    </div>
  );
}
