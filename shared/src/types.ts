export type AppErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'NETWORK_ERROR'
  | 'UNKNOWN_ERROR';

export interface ApiErrorResponse {
  error: {
    code: AppErrorCode;
    message: string;
    details?: unknown;
  };
}

export interface AuthConfigDto {
  turnstileSiteKey: string | null;
  emailEnabled: boolean;
}

export interface UserDto {
  id: string;
  email: string;
  fullName: string;
  createdAt: string;
}

export interface ProjectDto {
  id: string;
  name: string;
  color: string;
  icon: string;
  isArchived: boolean;
  position: number;
  totalTasks: number;
  completedTasks: number;
  createdAt: string;
  updatedAt: string;
}

export interface SectionDto {
  id: string;
  projectId: string;
  name: string;
  position: number;
  createdAt: string;
}

export type TaskPriority = 1 | 2 | 3 | 4;
export type TaskViewType = 'inbox' | 'today' | 'upcoming' | 'completed' | 'project';

export interface TaskDto {
  id: string;
  parentTaskId: string | null;
  projectId: string | null;
  sectionId: string | null;
  title: string;
  description: string;
  dueDate: string | null;
  priority: TaskPriority;
  isCompleted: boolean;
  completedAt: string | null;
  position: number;
  subtaskCount: number;
  completedSubtaskCount: number;
  overdueSubtaskCount?: number;
  parentTitle?: string | null;
  parentDueDate?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ToggleTaskResponseDto {
  task: TaskDto;
  affectedSubtaskIds: string[];
}

export interface SearchResultDto {
  projects: ProjectDto[];
  tasks: TaskDto[];
}

export interface AiChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiProposedTaskDto {
  title: string;
  description: string;
  projectId: string | null;
  suggestedProjectName: string | null;
  sectionId: string | null;
  dueDate: string | null;
  priority: TaskPriority;
  isCompleted: boolean;
}

export interface AiParseResponseDto {
  reply: string;
  tasks: AiProposedTaskDto[];
  model: string;
}

export interface AiStatusDto {
  enabled: boolean;
  model: string | null;
}

export interface SessionDto {
  id: string;
  userAgent: string;
  lastActiveAt: string;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface CompletedTasksResponseDto {
  tasks: TaskDto[];
  nextCursor: string | null;
}

export interface RescheduleOverdueResponseDto {
  updatedCount: number;
  today: string;
  previousDueDates: Array<{ id: string; dueDate: string | null }>;
}
