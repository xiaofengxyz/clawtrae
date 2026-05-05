import React from 'react';
import { useDashboardStore } from '../state/useDashboardStore';
import { FilterConditions, Task } from '../types';
import { apiService } from '../api/client';

interface FilterBarProps {
  onToast: (message: string, type: 'success' | 'error' | 'warning') => void;
}

export function FilterBar({ onToast }: FilterBarProps) {
  const { filters, setFilters, resetFilters, tasks } = useDashboardStore();

  const assignees = React.useMemo(() => {
    const uniqueAssignees = new Set<string>();
    tasks.forEach((task) => {
      if (task.assignee) {
        uniqueAssignees.add(task.assignee);
      }
    });
    return Array.from(uniqueAssignees);
  }, [tasks]);

  const allTags = React.useMemo(() => {
    const uniqueTags = new Set<string>();
    tasks.forEach((task) => {
      task.tags.forEach((tag) => uniqueTags.add(tag));
    });
    return Array.from(uniqueTags);
  }, [tasks]);

  const handleFilterChange = async (newFilters: Partial<FilterConditions>) => {
    const currentFilters = useDashboardStore.getState().filters;
    const updatedFilters = { ...currentFilters, ...newFilters };

    setFilters(newFilters);

    const result = await apiService.saveFilters(updatedFilters);

    if (!result.success) {
      onToast(result.error || '筛选条件保存失败', 'error');
    }
  };

  const handleResetFilters = async () => {
    resetFilters();

    const currentFilters = useDashboardStore.getState().filters;
    const result = await apiService.saveFilters(currentFilters);

    if (!result.success) {
      onToast(result.error || '筛选条件重置保存失败', 'error');
    } else {
      onToast('筛选条件已重置', 'success');
    }
  };

  const toggleTag = (tag: string) => {
    const currentTags = filters.tags || [];
    const newTags = currentTags.includes(tag)
      ? currentTags.filter((t) => t !== tag)
      : [...currentTags, tag];
    handleFilterChange({ tags: newTags });
  };

  return (
    <div className="filter-bar">
      <div className="filter-section">
        <label htmlFor="search">搜索:</label>
        <input
          id="search"
          type="text"
          placeholder="搜索任务标题或描述..."
          value={filters.searchText || ''}
          onChange={(e) => handleFilterChange({ searchText: e.target.value })}
          className="filter-input"
        />
      </div>

      <div className="filter-section">
        <label htmlFor="priority">优先级:</label>
        <select
          id="priority"
          value={filters.priority || 'all'}
          onChange={(e) =>
            handleFilterChange({ priority: e.target.value as Task['priority'] | 'all' })
          }
          className="filter-select"
        >
          <option value="all">全部</option>
          <option value="high">高</option>
          <option value="medium">中</option>
          <option value="low">低</option>
        </select>
      </div>

      <div className="filter-section">
        <label htmlFor="assignee">负责人:</label>
        <select
          id="assignee"
          value={filters.assignee || 'all'}
          onChange={(e) =>
            handleFilterChange({ assignee: e.target.value as string | 'all' })
          }
          className="filter-select"
        >
          <option value="all">全部</option>
          {assignees.map((assignee) => (
            <option key={assignee} value={assignee}>
              {assignee}
            </option>
          ))}
        </select>
      </div>

      {allTags.length > 0 && (
        <div className="filter-section">
          <label>标签:</label>
          <div className="tag-filters">
            {allTags.map((tag) => (
              <button
                key={tag}
                className={`tag-filter ${filters.tags?.includes(tag) ? 'active' : ''}`}
                onClick={() => toggleTag(tag)}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>
      )}

      <button className="reset-btn" onClick={handleResetFilters}>
        重置筛选
      </button>
    </div>
  );
}
