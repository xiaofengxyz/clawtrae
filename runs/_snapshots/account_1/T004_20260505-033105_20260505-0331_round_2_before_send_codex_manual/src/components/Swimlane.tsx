import React from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Swimlane as SwimlaneType, Task } from '../types';
import { TaskCard } from './TaskCard';
import { EmptyState } from './EmptyState';
import { useDashboardStore } from '../state/useDashboardStore';

interface SwimlaneProps {
  swimlane: SwimlaneType;
  tasks: Task[];
  isOverLimit: boolean;
}

export function Swimlane({ swimlane, tasks, isOverLimit }: SwimlaneProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: swimlane.id,
  });

  const taskIds = tasks.map((task) => task.id);

  return (
    <div
      className={`
        flex-1 min-w-64 max-w-sm bg-gray-50 rounded-lg p-4 transition-colors
        ${isOver ? 'bg-blue-50' : ''}
        ${isOverLimit ? 'ring-2 ring-red-400' : ''}
      `}
    >
      <div className="flex justify-between items-center mb-4">
        <h3 className="font-semibold text-gray-700">{swimlane.name}</h3>
        <div className="flex items-center gap-2">
          <span
            className={`
              text-sm font-medium px-2 py-1 rounded
              ${isOverLimit ? 'bg-red-100 text-red-700' : 'bg-gray-200 text-gray-600'}
            `}
          >
            {tasks.length} / {swimlane.wipLimit}
          </span>
        </div>
      </div>

      {isOverLimit && (
        <div className="mb-4 p-2 bg-red-100 border border-red-300 rounded text-sm text-red-700">
          ⚠️ WIP 限制已超出！该泳道最多只能有 {swimlane.wipLimit} 个任务。
        </div>
      )}

      <div ref={setNodeRef} className="min-h-96">
        <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
          {tasks.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="space-y-3">
              {tasks.map((task) => (
                <TaskCard key={task.id} task={task} />
              ))}
            </div>
          )}
        </SortableContext>
      </div>
    </div>
  );
}
