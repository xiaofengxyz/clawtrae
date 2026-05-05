import React, { useState } from 'react';
import { DndContext, DragEndEvent, DragOverlay, closestCorners, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';
import { Swimlane } from './Swimlane';
import { TaskCard } from './TaskCard';
import { FilterBar } from './FilterBar';
import { AddTaskModal } from './AddTaskModal';
import { ErrorDisplay } from './ErrorDisplay';
import { useDashboardStore, useFilteredTasks } from '../state/useDashboardStore';
import { Swimlane as SwimlaneType, Task } from '../types';

export function Dashboard() {
  const swimlanes = useDashboardStore((state) => state.swimlanes);
  const tasks = useDashboardStore((state) => state.tasks);
  const moveTask = useDashboardStore((state) => state.moveTask);
  const reorderTask = useDashboardStore((state) => state.reorderTask);
  const selectedTaskId = useDashboardStore((state) => state.selectedTaskId);
  const updateSwimlane = useDashboardStore((state) => state.updateSwimlane);

  const { filteredTaskIds } = useFilteredTasks();

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedSwimlaneId, setSelectedSwimlaneId] = useState<string>('todo');
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );

  const getSwimlaneIdFromTaskId = (taskId: string): string | null => {
    for (const [swimlaneId, swimlane] of Object.entries(swimlanes)) {
      if (swimlane.taskIds.includes(taskId)) {
        return swimlaneId;
      }
    }
    return null;
  };

  const handleDragStart = (event: DragEndEvent) => {
    const { active } = event;
    const task = tasks[active.id as string];
    if (task) {
      setActiveTask(task);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveTask(null);

    if (!over) {
      return;
    }

    const activeId = active.id as string;
    const overId = over.id as string;

    if (activeId === overId) {
      return;
    }

    const activeSwimlaneId = getSwimlaneIdFromTaskId(activeId);
    if (!activeSwimlaneId) {
      return;
    }

    const activeSwimlane = swimlanes[activeSwimlaneId];
    if (!activeSwimlane) {
      return;
    }

    const checkWipLimit = (fromSwimlaneId: string, toSwimlaneId: string, taskId: string): boolean => {
      if (fromSwimlaneId === toSwimlaneId) {
        return true;
      }
      const targetSwimlane = swimlanes[toSwimlaneId];
      if (!targetSwimlane) {
        return false;
      }
      const currentCount = targetSwimlane.taskIds.length;
      const newCount = currentCount + 1;
      return newCount <= targetSwimlane.wipLimit;
    };

    const isOverSwimlane = Object.prototype.hasOwnProperty.call(swimlanes, overId);

    try {
      if (isOverSwimlane) {
        const targetSwimlaneId = overId;
        const targetSwimlane = swimlanes[targetSwimlaneId];

        if (activeSwimlaneId === targetSwimlaneId) {
          return;
        }

        if (!checkWipLimit(activeSwimlaneId, targetSwimlaneId, activeId)) {
          console.warn(`Cannot move task: target swimlane "${targetSwimlane.name}" would exceed WIP limit of ${targetSwimlane.wipLimit}`);
          return;
        }

        const newIndex = targetSwimlane.taskIds.length;

        if (filteredTaskIds[activeSwimlaneId]?.includes(activeId)) {
          moveTask(activeId, activeSwimlaneId, targetSwimlaneId, newIndex);
        }
        return;
      }

      const overSwimlaneId = getSwimlaneIdFromTaskId(overId);
      if (!overSwimlaneId) {
        return;
      }

      const overSwimlane = swimlanes[overSwimlaneId];
      if (!overSwimlane) {
        return;
      }

      if (activeSwimlaneId === overSwimlaneId) {
        const activeFilteredTasks = filteredTaskIds[activeSwimlaneId] || [];
        const activeIndex = activeFilteredTasks.indexOf(activeId);
        const overIndex = activeFilteredTasks.indexOf(overId);

        if (activeIndex !== -1 && overIndex !== -1) {
          const allTaskIds = [...activeSwimlane.taskIds];
          const actualActiveIndex = allTaskIds.indexOf(activeId);
          const actualOverIndex = allTaskIds.indexOf(overId);

          if (actualActiveIndex !== -1 && actualOverIndex !== -1) {
            reorderTask(activeSwimlaneId, activeId, actualOverIndex);
          }
        }
      } else {
        if (!checkWipLimit(activeSwimlaneId, overSwimlaneId, activeId)) {
          console.warn(`Cannot move task: target swimlane "${overSwimlane.name}" would exceed WIP limit of ${overSwimlane.wipLimit}`);
          return;
        }

        const overFilteredTasks = filteredTaskIds[overSwimlaneId] || [];
        const overIndex = overFilteredTasks.indexOf(overId);
        const targetSwimlane = swimlanes[overSwimlaneId];
        const allOverTaskIds = [...targetSwimlane.taskIds];
        const actualOverIndex = overIndex >= 0 ? allOverTaskIds.indexOf(overId) : allOverTaskIds.length;
        const newIndex = actualOverIndex >= 0 ? actualOverIndex : allOverTaskIds.length;

        if (filteredTaskIds[activeSwimlaneId]?.includes(activeId)) {
          moveTask(activeId, activeSwimlaneId, overSwimlaneId, newIndex);
        }
      }
    } catch (error) {
      console.error('Drag operation failed:', error);
    }
  };

  const handleAddTask = (swimlaneId: string) => {
    setSelectedSwimlaneId(swimlaneId);
    setEditingTask(null);
    setIsAddModalOpen(true);
  };

  const handleEditTask = (task: Task) => {
    setEditingTask(task);
    setIsAddModalOpen(true);
  };

  const handleUpdateWipLimit = (swimlaneId: string, newLimit: number) => {
    if (newLimit >= 0 && Number.isInteger(newLimit)) {
      updateSwimlane(swimlaneId, { wipLimit: newLimit });
    }
  };

  const sortedSwimlanes = Object.values(swimlanes).sort((a, b) => a.order - b.order);

  const getTasksForSwimlane = (swimlane: SwimlaneType): Task[] => {
    const filteredIds = filteredTaskIds[swimlane.id] || [];
    return filteredIds
      .map((id) => tasks[id])
      .filter((task): task is Task => task !== undefined);
  };

  const isSwimlaneOverLimit = (swimlane: SwimlaneType): boolean => {
    return swimlane.taskIds.length > swimlane.wipLimit;
  };

  const selectedTask = selectedTaskId ? tasks[selectedTaskId] : null;

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex justify-between items-center">
            <h1 className="text-2xl font-bold text-gray-900">研发任务看板</h1>
            <button
              onClick={() => handleAddTask('todo')}
              className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-lg shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
            >
              <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              添加任务
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <FilterBar />

        {selectedTask && (
          <div className="mb-6 bg-white rounded-lg shadow-sm border border-blue-200 p-4">
            <div className="flex justify-between items-start">
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-gray-900">{selectedTask.title}</h3>
                {selectedTask.description && (
                  <p className="mt-1 text-gray-600">{selectedTask.description}</p>
                )}
              </div>
              <div className="flex items-center gap-2 ml-4">
                <button
                  onClick={() => handleEditTask(selectedTask)}
                  className="px-3 py-1 text-sm text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded transition-colors"
                >
                  编辑
                </button>
                <button
                  onClick={() => useDashboardStore.getState().selectTask(null)}
                  className="text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        )}

        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <div className="flex gap-4 overflow-x-auto pb-4">
            {sortedSwimlanes.map((swimlane) => {
              const swimlaneTasks = getTasksForSwimlane(swimlane);
              const isOverLimit = isSwimlaneOverLimit(swimlane);

              return (
                <div key={swimlane.id} className="flex-shrink-0 w-72">
                  <Swimlane
                    swimlane={swimlane}
                    tasks={swimlaneTasks}
                    isOverLimit={isOverLimit}
                  />
                  <div className="mt-2 flex justify-center">
                    <button
                      onClick={() => handleAddTask(swimlane.id)}
                      className="text-sm text-gray-500 hover:text-gray-700 flex items-center gap-1 transition-colors"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                      </svg>
                      添加任务
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <DragOverlay>
            {activeTask ? (
              <div className="opacity-90 shadow-xl transform rotate-1">
                <TaskCard task={activeTask} />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </main>

      <AddTaskModal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditingTask(null);
        }}
        initialSwimlaneId={selectedSwimlaneId}
        editTask={editingTask}
      />

      <ErrorDisplay />
    </div>
  );
}
