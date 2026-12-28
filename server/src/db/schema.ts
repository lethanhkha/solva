import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    fullName: text('full_name').notNull().default(''),
    plan: text('plan').notNull().default('free'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [check('chk_users_plan', sql`${table.plan} IN ('free', 'pro', 'max')`)],
);

export const aiUsageLogs = pgTable(
  'ai_usage_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    model: text('model').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_ai_usage_user_created').on(table.userId, table.createdAt)],
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    userAgent: text('user_agent').notNull().default(''),
    lastActiveAt: timestamp('last_active_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_sessions_token_hash').on(table.tokenHash),
    index('idx_sessions_expires_at').on(table.expiresAt),
  ],
);

export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_password_reset_tokens_hash').on(table.tokenHash),
    index('idx_password_reset_tokens_user').on(table.userId, table.expiresAt),
  ],
);

export const projects = pgTable(
  'projects',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    color: text('color').notNull().default('#64748B'),
    icon: text('icon').notNull().default('folder'),
    isArchived: boolean('is_archived').notNull().default(false),
    position: doublePrecision('position').notNull().default(1000),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('chk_projects_name_len', sql`char_length(trim(${table.name})) BETWEEN 1 AND 80`),
    index('idx_projects_user_active').on(table.userId, table.isArchived, table.position),
  ],
);

export const sections = pgTable(
  'sections',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    position: doublePrecision('position').notNull().default(1000),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('chk_sections_name_len', sql`char_length(trim(${table.name})) BETWEEN 1 AND 80`),
    index('idx_sections_project').on(table.projectId, table.position),
  ],
);

export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'cascade' }),
    sectionId: uuid('section_id').references(() => sections.id, { onDelete: 'set null' }),
    parentTaskId: uuid('parent_task_id').references((): AnyPgColumn => tasks.id, {
      onDelete: 'cascade',
    }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    dueDate: date('due_date', { mode: 'string' }),
    recurrenceRule: text('recurrence_rule'),
    recurrenceInterval: smallint('recurrence_interval').notNull().default(1),
    priority: smallint('priority').notNull().default(4),
    isCompleted: boolean('is_completed').notNull().default(false),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    position: doublePrecision('position').notNull().default(1000),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('chk_tasks_title_len', sql`char_length(trim(${table.title})) BETWEEN 1 AND 200`),
    check('chk_tasks_priority_range', sql`${table.priority} BETWEEN 1 AND 4`),
    check(
      'chk_tasks_recurrence_rule',
      sql`${table.recurrenceRule} IS NULL OR ${table.recurrenceRule} IN ('daily', 'weekdays', 'weekly', 'monthly')`,
    ),
    check('chk_tasks_recurrence_interval', sql`${table.recurrenceInterval} BETWEEN 1 AND 30`),
    check(
      'chk_tasks_no_self_parent',
      sql`${table.parentTaskId} IS NULL OR ${table.parentTaskId} <> ${table.id}`,
    ),
    index('idx_tasks_user_inbox')
      .on(table.userId, table.isCompleted, table.position)
      .where(sql`${table.projectId} IS NULL`),
    index('idx_tasks_user_due')
      .on(table.userId, table.isCompleted, table.dueDate)
      .where(sql`${table.dueDate} IS NOT NULL`),
    index('idx_tasks_user_project').on(
      table.userId,
      table.projectId,
      table.sectionId,
      table.isCompleted,
      table.position,
    ),
    index('idx_tasks_user_completed')
      .on(table.userId, table.completedAt)
      .where(sql`${table.isCompleted} = true`),
    index('idx_tasks_parent')
      .on(table.userId, table.parentTaskId, table.position)
      .where(sql`${table.parentTaskId} IS NOT NULL`),
  ],
);

export const tags = pgTable(
  'tags',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    color: text('color').notNull().default('#64748B'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('chk_tags_name_len', sql`char_length(trim(${table.name})) BETWEEN 1 AND 40`),
    index('idx_tags_user').on(table.userId, table.createdAt),
  ],
);

export const taskTags = pgTable(
  'task_tags',
  {
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.taskId, table.tagId] }),
    index('idx_task_tags_tag').on(table.tagId),
  ],
);

export const focusSessions = pgTable(
  'focus_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    taskId: uuid('task_id').references(() => tasks.id, { onDelete: 'set null' }),
    mode: text('mode').notNull().default('focus'),
    plannedSeconds: integer('planned_seconds').notNull(),
    actualSeconds: integer('actual_seconds').notNull(),
    status: text('status').notNull().default('completed'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('chk_focus_mode', sql`${table.mode} IN ('focus', 'short_break', 'long_break')`),
    check('chk_focus_status', sql`${table.status} IN ('completed', 'abandoned')`),
    check('chk_focus_planned', sql`${table.plannedSeconds} BETWEEN 60 AND 7200`),
    check('chk_focus_actual', sql`${table.actualSeconds} BETWEEN 60 AND 7200`),
    index('idx_focus_sessions_user_started').on(table.userId, table.startedAt),
    index('idx_focus_sessions_task')
      .on(table.userId, table.taskId)
      .where(sql`${table.taskId} IS NOT NULL`),
  ],
);
