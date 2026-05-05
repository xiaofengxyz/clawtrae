export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done';

export interface Task {
  id: string;
  title: string;
  description?: string;
  priority: TaskPriority;
  status: TaskStatus;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
  assignee?: string;
  dueDate?: Date;
  swimlaneId: string;
}

export interface Swimlane {
  id: string;
  name: string;
  status: TaskStatus;
  wipLimit: number;
  taskIds: string[];
  order: number;
}

export interface FilterCriteria {
  searchText: string;
  priorities: TaskPriority[];
  tags: string[];
  assignees: string[];
  dateRange?: {
    start: Date;
    end: Date;
  };
}

export interface DashboardState {
  swimlanes: Record<string, Swimlane>;
  tasks: Record<string, Task>;
  filters: FilterCriteria;
  selectedTaskId: string | null;
  loading: boolean;
  error: string | null;
}

export interface ApiError {
  message: string;
  code?: string;
  status?: number;
}

export interface DashboardStore extends DashboardState {
  setSwimlanes: (swimlanes: Record<string, Swimlane>) => void;
  setTasks: (tasks: Record<string, Task>) => void;
  setFilters: (filters: Partial<FilterCriteria>) => void;
  selectTask: (taskId: string | null) => void;
  moveTask: (taskId: string, fromSwimlaneId: string, toSwimlaneId: string, newIndex: number) => void;
  reorderTask: (swimlaneId: string, taskId: string, newIndex: number) => void;
  addTask: (task: Omit<Task>) => void;
  updateTask: (taskId: string, updates: Partial<Task>) => void;
  deleteTask: (taskId: string) => void;
  addSwimlane: (swimlane: Omit<Swimlane, 'id' | 'taskIds'>) => void;
  updateSwimlane: (swimlaneId: string, updates: Partial<Swimlane>) => void;
  deleteSwimlane: (swimlaneId: string) => void;
  resetFilters: () => void;
  loadData: () => Promise<void>;
  saveData: () => Promise<void>;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  clearError: () => void;
}

export const defaultFilterCriteria: FilterCriteria = {
  searchText: '',
  priorities: [],
  tags: [],
  assignees: [],
};

export const defaultSwimlanes: Record<string, Swimlane> = {
  'todo': {
    id: 'todo',
    name: '待办',
    status: 'todo',
    wipLimit: 10,
    taskIds: [],
    order: 0,
  },
  'in_progress': {
    id: 'in_progress',
    name: '进行中',
    status: 'in_progress',
    wipLimit: 5,
    taskIds: [],
    order: 1,
  },
  'review': {
    id: 'review',
    name: '审核中',
    status: 'review',
    wipLimit: 3,
    taskIds: [],
    order: 2,
  },
  'done': {
    id: 'done',
    name: '已完成',
    status: 'done',
    wipLimit: 20,
    taskIds: [],
    order: 3,
  },
};
