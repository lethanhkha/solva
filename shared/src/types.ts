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

export type PlanTier = 'free' | 'pro' | 'max';

export interface PlanConfigDto {
  id: PlanTier;
  name: string;
  priceMonthlyVnd: number;
  priceLabel: string;
  aiDailyLimit: number;
  aiMonthlyLimit: number;
  highlighted: boolean;
  badge?: string;
  description: string;
  features: string[];
}

export interface AiQuotaDto {
  plan: PlanTier;
  usedToday: number;
  dailyLimit: number;
  usedThisMonth: number;
  monthlyLimit: number;
  remainingToday: number;
  remainingThisMonth: number;
  resetsAtDaily: string;
  resetsAtMonthly: string;
}

export interface UserDto {
  id: string;
  email: string;
  fullName: string;
  plan: PlanTier;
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
export type TaskViewType =
  'inbox' | 'today' | 'upcoming' | 'completed' | 'project' | 'tag' | 'calendar';
export type RecurrenceRule = 'daily' | 'weekdays' | 'weekly' | 'monthly';

export interface TagSummaryDto {
  id: string;
  name: string;
  color: string;
}

export interface TagDto extends TagSummaryDto {
  taskCount: number;
  createdAt: string;
}

export interface TaskDto {
  id: string;
  parentTaskId: string | null;
  projectId: string | null;
  sectionId: string | null;
  title: string;
  description: string;
  dueDate: string | null;
  recurrenceRule: RecurrenceRule | null;
  recurrenceInterval: number;
  priority: TaskPriority;
  isCompleted: boolean;
  completedAt: string | null;
  position: number;
  subtaskCount: number;
  completedSubtaskCount: number;
  overdueSubtaskCount?: number;
  parentTitle?: string | null;
  parentDueDate?: string | null;
  tags: TagSummaryDto[];
  createdAt: string;
  updatedAt: string;
}

export interface ToggleTaskResponseDto {
  task: TaskDto;
  affectedSubtaskIds: string[];
  nextRecurringTask?: TaskDto | null;
}

export type BulkTaskActionType =
  | 'complete'
  | 'reopen'
  | 'set_due_date'
  | 'set_priority'
  | 'move_project'
  | 'add_tags'
  | 'remove_tags'
  | 'delete';

export interface BulkTaskActionResponseDto {
  action: BulkTaskActionType;
  affectedCount: number;
  spawnedRecurringCount?: number;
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
  recurrenceRule: RecurrenceRule | null;
  recurrenceInterval: number;
  tagIds: string[];
  suggestedTagNames: string[];
  subtasks: string[];
  priority: TaskPriority;
  isCompleted: boolean;
}

export interface AiParseResponseDto {
  reply: string;
  tasks: AiProposedTaskDto[];
  model: string;
  quota?: AiQuotaDto;
}

export interface AiStatusDto {
  enabled: boolean;
  model: string | null;
  quota?: AiQuotaDto;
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

export type FocusSessionMode = 'focus' | 'short_break' | 'long_break';
export type FocusSessionStatus = 'completed' | 'abandoned';
export type AnalyticsRange = '7d' | '30d' | '90d';

export interface FocusSessionDto {
  id: string;
  taskId: string | null;
  taskTitle: string | null;
  projectId: string | null;
  projectName: string | null;
  projectColor: string | null;
  mode: FocusSessionMode;
  plannedSeconds: number;
  actualSeconds: number;
  status: FocusSessionStatus;
  startedAt: string;
  endedAt: string;
  createdAt: string;
}

export interface AnalyticsDailyPointDto {
  date: string;
  completedTasks: number;
  focusMinutes: number;
}

export interface AnalyticsProjectStatDto {
  projectId: string | null;
  projectName: string;
  color: string;
  completedTasks: number;
  focusMinutes: number;
}

export interface AnalyticsPriorityStatDto {
  priority: TaskPriority;
  completedTasks: number;
  activeTasks: number;
}

export interface AnalyticsOverviewDto {
  range: AnalyticsRange;
  from: string;
  to: string;
  summary: {
    completedTasks: number;
    activeTasks: number;
    overdueTasks: number;
    focusMinutes: number;
    focusSessionsCount: number;
    currentStreakDays: number;
    bestStreakDays: number;
  };
  dailySeries: AnalyticsDailyPointDto[];
  byProject: AnalyticsProjectStatDto[];
  byPriority: AnalyticsPriorityStatDto[];
}

export interface ExportProjectItemDto {
  id: string;
  name: string;
  color: string;
  icon: string;
  isArchived: boolean;
  position: number;
}

export interface ExportSectionItemDto {
  id: string;
  projectId: string;
  name: string;
  position: number;
}

export interface ExportTagItemDto {
  id: string;
  name: string;
  color: string;
}

export interface ExportTaskItemDto {
  id: string;
  parentTaskId: string | null;
  projectId: string | null;
  sectionId: string | null;
  title: string;
  description: string;
  dueDate: string | null;
  recurrenceRule: RecurrenceRule | null;
  recurrenceInterval: number;
  priority: TaskPriority;
  isCompleted: boolean;
  completedAt: string | null;
  position: number;
  tagIds: string[];
}

export interface SolvaExportBundleDto {
  version: 1;
  exportedAt: string;
  source: 'solva';
  projects: ExportProjectItemDto[];
  sections: ExportSectionItemDto[];
  tags: ExportTagItemDto[];
  tasks: ExportTaskItemDto[];
}

export interface DataImportResultDto {
  projectsCreated: number;
  projectsReused: number;
  sectionsCreated: number;
  sectionsReused: number;
  tagsCreated: number;
  tagsReused: number;
  tasksCreated: number;
  subtasksCreated: number;
}
