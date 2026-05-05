import React, { useMemo } from 'react';
import { TaskPriority, FilterCriteria } from '../types';
import { useDashboardStore, useFilteredTasks } from '../state/useDashboardStore';

const priorityLabels: Record<TaskPriority, string> = {
  low: '低',
  medium: '中',
  high: '高',
  urgent: '紧急',
};

const priorityColors: Record<TaskPriority, string> = {
  low: 'bg-green-100 text-green-800 hover:bg-green-200',
  medium: 'bg-yellow-100 text-yellow-800 hover:bg-yellow-200',
  high: 'bg-orange-100 text-orange-800 hover:bg-orange-200',
  urgent: 'bg-red-100 text-red-800 hover:bg-red-200',
};

export function FilterBar() {
  const filters = useDashboardStore((state) => state.filters);
  const setFilters = useDashboardStore((state) => state.setFilters);
  const resetFilters = useDashboardStore((state) => state.resetFilters);
  const { tasks } = useFilteredTasks();

  const availableTags = useMemo(() => {
    const tags = new Set<string>();
    Object.values(tasks).forEach((task) => {
      task.tags.forEach((tag) => tags.add(tag));
    });
    return Array.from(tags);
  }, [tasks]);

  const availableAssignees = useMemo(() => {
    const assignees = new Set<string>();
    Object.values(tasks).forEach((task) => {
      if (task.assignee) {
        assignees.add(task.assignee);
      }
    });
    return Array.from(assignees);
  }, [tasks]);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFilters({ searchText: e.target.value });
  };

  const togglePriority = (priority: TaskPriority) => {
    const currentPriorities = filters.priorities;
    const newPriorities = currentPriorities.includes(priority)
      ? currentPriorities.filter((p) => p !== priority)
      : [...currentPriorities, priority];
    setFilters({ priorities: newPriorities });
  };

  const toggleTag = (tag: string) => {
    const currentTags = filters.tags;
    const newTags = currentTags.includes(tag)
      ? currentTags.filter((t) => t !== tag)
      : [...currentTags, tag];
    setFilters({ tags: newTags });
  };

  const toggleAssignee = (assignee: string) => {
    const currentAssignees = filters.assignees;
    const newAssignees = currentAssignees.includes(assignee)
      ? currentAssignees.filter((a) => a !== assignee)
      : [...currentAssignees, assignee];
    setFilters({ assignees: newAssignees });
  };

  const hasActiveFilters =
    filters.searchText !== '' ||
    filters.priorities.length > 0 ||
    filters.tags.length > 0 ||
    filters.assignees.length > 0;

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <div className="flex-1 relative">
            <svg
              className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
            <input
              type="text"
              placeholder="搜索任务标题或描述..."
              value={filters.searchText}
              onChange={handleSearchChange}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          {hasActiveFilters && (
            <button
              onClick={resetFilters}
              className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors"
            >
              清除筛选
            </button>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-gray-700 min-w-16">优先级:</span>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(priorityLabels) as TaskPriority[]).map((priority) => (
                <button
                  key={priority}
                  onClick={() => togglePriority(priority)}
                  className={`
                    px-3 py-1 text-sm font-medium rounded-full transition-all
                    ${filters.priorities.includes(priority)
                      ? `${priorityColors[priority]} ring-2 ring-offset-1`
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }
                  `}
                >
                  {priorityLabels[priority]}
                </button>
              ))}
            </div>
          </div>

          {availableTags.length > 0 && (
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium text-gray-700 min-w-16">标签:</span>
              <div className="flex flex-wrap gap-2">
                {availableTags.map((tag) => (
                  <button
                    key={tag}
                    onClick={() => toggleTag(tag)}
                    className={`
                      px-3 py-1 text-sm font-medium rounded-lg transition-all
                      ${filters.tags.includes(tag)
                        ? 'bg-blue-100 text-blue-800 ring-2 ring-blue-300'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }
                    `}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          )}

          {availableAssignees.length > 0 && (
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium text-gray-700 min-w-16">负责人:</span>
              <div className="flex flex-wrap gap-2">
                {availableAssignees.map((assignee) => (
                  <button
                    key={assignee}
                    onClick={() => toggleAssignee(assignee)}
                    className={`
                      px-3 py-1 text-sm font-medium rounded-lg transition-all
                      ${filters.assignees.includes(assignee)
                        ? 'bg-purple-100 text-purple-800 ring-2 ring-purple-300'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }
                    `}
                  >
                    {assignee}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
