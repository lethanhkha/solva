import { z } from 'zod';
import { PROJECT_ICONS } from './constants.js';

const hexColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Mã màu không hợp lệ');
const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Định dạng ngày phải là YYYY-MM-DD');

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email không hợp lệ').max(120),
  password: z
    .string()
    .min(6, 'Mật khẩu phải có ít nhất 6 ký tự')
    .max(100, 'Mật khẩu tối đa 100 ký tự'),
  fullName: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập họ tên')
    .max(80, 'Họ tên tối đa 80 ký tự'),
  website: z.string().max(200).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
  website: z.string().max(200).optional(),
});

export const createProjectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Tên dự án không được để trống')
    .max(80, 'Tên dự án tối đa 80 ký tự'),
  color: hexColorSchema.default('#64748B'),
  icon: z.enum(PROJECT_ICONS).default('folder'),
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(1, 'Tên dự án không được để trống').max(80).optional(),
  color: hexColorSchema.optional(),
  icon: z.enum(PROJECT_ICONS).optional(),
  isArchived: z.boolean().optional(),
  position: z.number().finite().optional(),
});

export const createSectionSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Tên phân mục không được để trống')
    .max(80, 'Tên phân mục tối đa 80 ký tự'),
});

export const updateSectionSchema = z.object({
  name: z.string().trim().min(1, 'Tên phân mục không được để trống').max(80).optional(),
  position: z.number().finite().optional(),
});

export const createTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Tiêu đề công việc không được để trống')
    .max(200, 'Tiêu đề tối đa 200 ký tự'),
  description: z.string().max(2000, 'Mô tả tối đa 2000 ký tự').default(''),
  parentTaskId: z.string().uuid('ID công việc cha không hợp lệ').nullable().optional(),
  projectId: z.string().uuid('ID dự án không hợp lệ').nullable().optional(),
  sectionId: z.string().uuid('ID phân mục không hợp lệ').nullable().optional(),
  dueDate: dateStringSchema.nullable().optional(),
  priority: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).default(4),
  subtasks: z
    .array(
      z
        .string()
        .trim()
        .min(1, 'Tên việc con không được để trống')
        .max(200, 'Tên việc con tối đa 200 ký tự'),
    )
    .max(20, 'Tối đa 20 việc con mỗi lượt')
    .optional(),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(1, 'Tiêu đề không được để trống').max(200).optional(),
  description: z.string().max(2000).optional(),
  parentTaskId: z.string().uuid('ID công việc cha không hợp lệ').nullable().optional(),
  projectId: z.string().uuid().nullable().optional(),
  sectionId: z.string().uuid().nullable().optional(),
  dueDate: dateStringSchema.nullable().optional(),
  priority: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).optional(),
  isCompleted: z.boolean().optional(),
  position: z.number().finite().optional(),
});

export const toggleTaskSchema = z.object({
  isCompleted: z.boolean().optional(),
  cascadeSubtasks: z.boolean().optional(),
  restoreSubtaskIds: z.array(z.string().uuid()).max(200).optional(),
});

export const reorderTaskSchema = z.object({
  taskId: z.string().uuid(),
  position: z.number().finite(),
  sectionId: z.string().uuid().nullable().optional(),
});

export const aiChatMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(2000),
});

export const aiParseNoteSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập nội dung ghi chú')
    .max(2000, 'Ghi chú tối đa 2000 ký tự'),
  today: dateStringSchema,
  history: z.array(aiChatMessageSchema).max(6).optional(),
});

export const aiProposedTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(2000).default(''),
  projectId: z.string().uuid().nullable().default(null),
  suggestedProjectName: z.string().trim().max(80).nullable().default(null),
  sectionId: z.string().uuid().nullable().default(null),
  dueDate: dateStringSchema.nullable().default(null),
  priority: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).default(4),
  isCompleted: z.boolean().default(false),
});

export const batchTaskItemSchema = createTaskSchema.extend({
  suggestedProjectName: z.string().trim().max(80).nullable().optional(),
  isCompleted: z.boolean().default(false),
});

export const batchCreateTasksSchema = z.object({
  tasks: z
    .array(batchTaskItemSchema)
    .min(1, 'Cần ít nhất 1 công việc')
    .max(20, 'Tối đa 20 công việc mỗi lượt'),
});
