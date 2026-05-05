import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { format } from 'date-fns';
import { Task, TaskPriority } from '../types';
import { useDashboardStore } from '../state/useDashboardStore';

const priorityColors: Record<TaskPriority, string> = {
  low: 'bg-green-100 text-green-800',
  medium: 'bg-yellow-100 text-yellow-800',
  high: 'bg-orange-100 text-orange-800',
  urgent: 'bg-red-100 text-red-800',
};

const priorityLabels: Record<TaskPriority, string> = {
  low: '低',
  medium: '中',
  high: '高',
  urgent: '紧急',
};

interface TaskCardProps {
  task: Task;
  isSelected?: boolean;
}

export function TaskCard({ task, isSelected = false }: TaskCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id });

  const selectTask = useDashboardStore((state) => state.selectTask);
  const selectedTaskId = useDashboardStore((state) => state.selectedTaskId);
  const deleteTask = useDashboardStore((state) => state.deleteTask);

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const handleClick = (e: React.MouseEvent) => {
    if (!e.defaultPrevented) {
      selectTask(task.id);
    }
  };

  const handleDelete = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (window.confirm('确定要删除这个任务吗？')) {
      deleteTask(task.id);
    }
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={handleClick}
      className={`
        bg-white rounded-lg shadow-sm border-2 p-3 cursor-grab active:cursor-grabbing
        transition-all duration-200 hover:shadow-md
        ${isSelected ? 'border-blue-500 ring-2 ring-blue-200' : 'border-gray-200 hover:border-gray-300'}
        ${isDragging ? 'z-50 shadow-lg' : ''}
      `}
    >
      <div className="flex justify-between items-start mb-2">
        <h4 className="font-medium text-gray-900 text-sm line-clamp-2 flex-1">
          {task.title}
        </h4>
        <button
          onClick={handleDelete}
          className="ml-2 text-gray-400 hover:text-red-500 transition-colors"
          title="删除任务"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {task.description && (
        <p className="text-gray-600 text-xs mb-2 line-clamp-2">
          {task.description}
        </p>
      )}

      <div className="flex flex-wrap gap-1 mb-2">
        {task.tags.map((tag) => (
          <span
            key={tag}
            className="inline-block px-2 py-0.5 text-xs bg-blue-50 text-blue-700 rounded"
          >
            {tag}
          </span>
        ))}
      </div>

      <div className="flex justify-between items-center">
        <span
          className={`inline-block px-2 py-0.5 text-xs font-medium rounded ${priorityColors[task.priority]}`}
        >
          {priorityLabels[task.priority]}
        </span>

        <div className="flex items-center gap-2 text-xs text-gray-500">
          {task.assignee && (
            <span className="flex items-center gap-1">
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              {task.assignee}
            </span>
          )}
          {task.dueDate && (
            <span className="flex items-center gap-1">
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              {format(new Date(task.dueDate), 'MM-dd')}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
