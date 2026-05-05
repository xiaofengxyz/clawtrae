export interface Task {
  id: string;
  title: string;
  description?: string;
  assignee?: string;
  priority: 'low' | 'medium' | 'high';
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Lane {
  id: string;
  title: string;
  taskIds: string[];
  wipLimit?: number;
  color?: string;
}

export interface FilterConditions {
  searchText?: string;
  priority?: Task['priority'] | 'all';
  assignee?: string | 'all';
  tags?: string[];
}

export interface DashboardData {
  lanes: Lane[];
  tasks: Task[];
  filters: FilterConditions;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}
