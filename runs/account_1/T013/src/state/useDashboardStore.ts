import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Task, Lane, FilterConditions } from '../types';

interface DragSnapshot {
  taskId: string;
  fromLaneId: string;
  fromIndex: number;
  lanes: Lane[];
}

interface DashboardState {
  lanes: Lane[];
  tasks: Task[];
  filters: FilterConditions;
  selectedTaskId: string | null;
  isLoading: boolean;
  error: string | null;
  dragSnapshot: DragSnapshot | null;

  setLanes: (lanes: Lane[]) => void;
  setTasks: (tasks: Task[]) => void;
  setFilters: (filters: Partial<FilterConditions>) => void;
  resetFilters: () => void;

  addTask: (task: Task, laneId: string) => void;
  updateTask: (taskId: string, updates: Partial<Task>) => void;
  deleteTask: (taskId: string) => void;

  moveTask: (
    taskId: string,
    fromLaneId: string,
    toLaneId: string,
    toIndex: number
  ) => boolean;

  reorderTasks: (laneId: string, fromIndex: number, toIndex: number) => void;

  setSelectedTask: (taskId: string | null) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;

  getFilteredTasks: () => Task[];
  getLaneTasks: (laneId: string) => Task[];
  checkWipLimit: (laneId: string) => { isOverLimit: boolean; currentCount: number; limit: number | undefined };

  saveDragSnapshot: (taskId: string) => void;
  restoreDragSnapshot: () => void;
  clearDragSnapshot: () => void;
}

const initialLanes: Lane[] = [
  { id: 'todo', title: '待办', taskIds: [], wipLimit: 5, color: '#3b82f6' },
  { id: 'in-progress', title: '进行中', taskIds: [], wipLimit: 3, color: '#f59e0b' },
  { id: 'review', title: '待评审', taskIds: [], wipLimit: 4, color: '#8b5cf6' },
  { id: 'done', title: '已完成', taskIds: [], color: '#10b981' },
];

const initialTasks: Task[] = [
  {
    id: 'task-1',
    title: '设计用户认证模块开发',
    description: '实现用户登录、注册和权限管理功能',
    assignee: '张三',
    priority: 'high',
    tags: ['前端', '核心功能'],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'task-2',
    title: 'API接口文档',
    description: '编写RESTful API接口文档',
    assignee: '李四',
    priority: 'medium',
    tags: ['文档'],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'task-3',
    title: '单元测试编写',
    description: '为核心业务逻辑编写单元测试',
    assignee: '王五',
    priority: 'high',
    tags: ['测试', '质量保证'],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'task-4',
    title: '性能优化',
    description: '优化页面加载速度和响应时间',
    assignee: '张三',
    priority: 'low',
    tags: ['性能'],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

const initialFilters: FilterConditions = {
  searchText: '',
  priority: 'all',
  assignee: 'all',
  tags: [],
};

const mergeFilters = (persisted: unknown, initial: FilterConditions): FilterConditions => {
  if (typeof persisted !== 'object' || persisted === null) {
    return { ...initial };
  }
  const p = persisted as Record<string, unknown>;
  return {
    searchText: typeof p.searchText === 'string' ? p.searchText : initial.searchText,
    priority:
      typeof p.priority === 'string' && ['all', 'low', 'medium', 'high'].includes(p.priority)
        ? (p.priority as FilterConditions['priority'])
        : initial.priority,
    assignee: typeof p.assignee === 'string' ? p.assignee : initial.assignee,
    tags: Array.isArray(p.tags) ? p.tags.filter((t): t is string => typeof t === 'string') : initial.tags,
  };
};

export const useDashboardStore = create<DashboardState>()(
  persist(
    (set, get) => ({
      lanes: initialLanes,
      tasks: initialTasks,
      filters: initialFilters,
      selectedTaskId: null,
      isLoading: false,
      error: null,
      dragSnapshot: null,

      setLanes: (lanes) => set({ lanes }),
      setTasks: (tasks) => set({ tasks }),
      setFilters: (newFilters) =>
        set((state) => ({
          filters: { ...state.filters, ...newFilters },
        })),
      resetFilters: () => set({ filters: { ...initialFilters } }),

      addTask: (task, laneId) =>
        set((state) => {
          const lane = state.lanes.find((l) => l.id === laneId);
          if (!lane) return state;

          return {
            tasks: [...state.tasks, task],
            lanes: state.lanes.map((l) =>
              l.id === laneId ? { ...l, taskIds: [...l.taskIds, task.id] } : l
            ),
          };
        }),

      updateTask: (taskId, updates) =>
        set((state) => ({
          tasks: state.tasks.map((task) =>
            task.id === taskId
              ? { ...task, ...updates, updatedAt: new Date().toISOString() }
              : task
          ),
        })),

      deleteTask: (taskId) =>
        set((state) => ({
          tasks: state.tasks.filter((task) => task.id !== taskId),
          lanes: state.lanes.map((lane) => ({
            ...lane,
            taskIds: lane.taskIds.filter((id) => id !== taskId),
          })),
          selectedTaskId: state.selectedTaskId === taskId ? null : state.selectedTaskId,
        })),

      moveTask: (taskId, fromLaneId, toLaneId, toIndex) => {
        const state = get();
        
        if (!taskId || !fromLaneId || !toLaneId) {
          return false;
        }

        if (fromLaneId === toLaneId) {
          return true;
        }

        const fromLane = state.lanes.find((l) => l.id === fromLaneId);
        const toLane = state.lanes.find((l) => l.id === toLaneId);
        
        if (!fromLane || !toLane) {
          return false;
        }

        const taskExistsInFrom = fromLane.taskIds.includes(taskId);
        if (!taskExistsInFrom) {
          return false;
        }

        if (toLane.wipLimit !== undefined) {
          const currentTaskIds = toLane.taskIds.filter((id) => id !== taskId);
          if (currentTaskIds.length >= toLane.wipLimit) {
            return false;
          }
        }

        const safeToIndex = Math.max(0, Math.min(toIndex, toLane.taskIds.length));

        set((state) => {
          const currentFromLane = state.lanes.find((l) => l.id === fromLaneId);
          const currentToLane = state.lanes.find((l) => l.id === toLaneId);
          
          if (!currentFromLane || !currentToLane) return state;

          const newFromTaskIds = currentFromLane.taskIds.filter((id) => id !== taskId);

          let newToTaskIds = currentToLane.taskIds.filter((id) => id !== taskId);
          const clampedIndex = Math.max(0, Math.min(safeToIndex, newToTaskIds.length));
          newToTaskIds.splice(clampedIndex, 0, taskId);

          return {
            lanes: state.lanes.map((lane) => {
              if (lane.id === fromLaneId) {
                return { ...lane, taskIds: newFromTaskIds };
              }
              if (lane.id === toLaneId) {
                return { ...lane, taskIds: newToTaskIds };
              }
              return lane;
            }),
          };
        });

        return true;
      },

      reorderTasks: (laneId, fromIndex, toIndex) => {
        if (!laneId || fromIndex === toIndex) return;

        set((state) => {
          const lane = state.lanes.find((l) => l.id === laneId);
          if (!lane) return state;

          const taskCount = lane.taskIds.length;
          if (taskCount < 2) return state;

          const safeFromIndex = Math.max(0, Math.min(fromIndex, taskCount - 1));
          const safeToIndex = Math.max(0, Math.min(toIndex, taskCount - 1));

          if (safeFromIndex === safeToIndex) return state;

          const newTaskIds = [...lane.taskIds];
          const movedTaskId = newTaskIds.splice(safeFromIndex, 1)[0];
          newTaskIds.splice(safeToIndex, 0, movedTaskId);

          return {
            lanes: state.lanes.map((l) =>
              l.id === laneId ? { ...l, taskIds: newTaskIds } : l
            ),
          };
        });
      },

      setSelectedTask: (taskId) => set({ selectedTaskId: taskId }),
      setLoading: (loading) => set({ isLoading: loading }),
      setError: (error) => set({ error }),

      getFilteredTasks: () => {
        const { tasks, filters } = get();

        return tasks.filter((task) => {
          if (filters.searchText) {
            const searchLower = filters.searchText.toLowerCase();
            const matchesSearch =
              task.title.toLowerCase().includes(searchLower) ||
              (task.description && task.description.toLowerCase().includes(searchLower));
            if (!matchesSearch) return false;
          }

          if (filters.priority && filters.priority !== 'all') {
            if (task.priority !== filters.priority) return false;
          }

          if (filters.assignee && filters.assignee !== 'all') {
            if (task.assignee !== filters.assignee) return false;
          }

          if (filters.tags && filters.tags.length > 0) {
            const hasMatchingTag = filters.tags.some((tag) => task.tags.includes(tag));
            if (!hasMatchingTag) return false;
          }

          return true;
        });
      },

      getLaneTasks: (laneId) => {
        const { lanes, tasks } = get();
        const lane = lanes.find((l) => l.id === laneId);
        if (!lane) return [];

        const filteredTasks = get().getFilteredTasks();
        const filteredTaskIds = filteredTasks.map((t) => t.id);

        return lane.taskIds
          .filter((id) => filteredTaskIds.includes(id))
          .map((id) => tasks.find((t) => t.id === id)!)
          .filter(Boolean);
      },

      checkWipLimit: (laneId) => {
        const { lanes } = get();
        const lane = lanes.find((l) => l.id === laneId);
        if (!lane || lane.wipLimit === undefined) {
          return { isOverLimit: false, currentCount: lane?.taskIds.length || 0, limit: undefined };
        }

        const currentCount = lane.taskIds.length;
        return {
          isOverLimit: currentCount > lane.wipLimit,
          currentCount,
          limit: lane.wipLimit,
        };
      },

      saveDragSnapshot: (taskId) => {
        if (!taskId) return;

        const state = get();
        const fromLaneId = state.lanes.find((lane) => lane.taskIds.includes(taskId))?.id;
        if (!fromLaneId) return;

        const fromLane = state.lanes.find((l) => l.id === fromLaneId);
        const fromIndex = fromLane?.taskIds.indexOf(taskId) ?? -1;
        if (fromIndex === -1) return;

        try {
          set({
            dragSnapshot: {
              taskId,
              fromLaneId,
              fromIndex,
              lanes: JSON.parse(JSON.stringify(state.lanes)),
            },
          });
        } catch (error) {
          console.error('Failed to save drag snapshot:', error);
        }
      },

      restoreDragSnapshot: () => {
        const snapshot = get().dragSnapshot;
        if (!snapshot) return;

        try {
          const restoredLanes = JSON.parse(JSON.stringify(snapshot.lanes));
          set({
            lanes: restoredLanes,
            dragSnapshot: null,
          });
        } catch (error) {
          console.error('Failed to restore drag snapshot:', error);
          set({ dragSnapshot: null });
        }
      },

      clearDragSnapshot: () => {
        set({ dragSnapshot: null });
      },
    }),
    {
      name: 'dashboard-storage',
      partialize: (state) => ({
        filters: state.filters,
      }),
      merge: (persistedState, currentState) => {
        const persisted = persistedState as { filters?: unknown } | undefined;
        return {
          ...currentState,
          filters: mergeFilters(persisted?.filters, initialFilters),
        };
      },
    }
  )
);
