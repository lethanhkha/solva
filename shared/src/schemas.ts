import { z } from 'zod';
import { ANALYTICS_RANGES, FOCUS_MODES, PROJECT_ICONS } from './constants.js';

const hexColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Mã màu dự án không hợp lệ.');
const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày hạn chót không hợp lệ. Vui lòng chọn lại từ lịch.');

const uuidRefSchema = (label: string) =>
  z.string().uuid(`Mã ${label} không hợp lệ. Vui lòng tải lại trang.`);

export const registerSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Địa chỉ email không đúng định dạng.')
    .max(120, 'Email tối đa 120 ký tự.'),
  password: z
    .string()
    .min(6, 'Mật khẩu cần có ít nhất 6 ký tự.')
    .max(100, 'Mật khẩu tối đa 100 ký tự.'),
  fullName: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập họ và tên.')
    .max(80, 'Họ và tên tối đa 80 ký tự.'),
  website: z.string().max(200, 'Dữ liệu không hợp lệ.').optional(),
  turnstileToken: z.string().max(4096, 'Mã xác minh không hợp lệ.').optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Địa chỉ email không đúng định dạng.'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu.'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Địa chỉ email không đúng định dạng.'),
  website: z.string().max(200, 'Dữ liệu không hợp lệ.').optional(),
  turnstileToken: z.string().max(4096, 'Mã xác minh không hợp lệ.').optional(),
});

export const resetPasswordSchema = z.object({
  token: z
    .string()
    .trim()
    .min(16, 'Liên kết đặt lại mật khẩu không hợp lệ.')
    .max(256, 'Liên kết đặt lại mật khẩu không hợp lệ.'),
  password: z
    .string()
    .min(6, 'Mật khẩu mới cần có ít nhất 6 ký tự.')
    .max(100, 'Mật khẩu tối đa 100 ký tự.'),
});

export const createProjectSchema = z.object({
  name: z.string().trim().min(1, 'Vui lòng nhập tên dự án.').max(80, 'Tên dự án tối đa 80 ký tự.'),
  color: hexColorSchema.default('#64748B'),
  icon: z.enum(PROJECT_ICONS, { message: 'Biểu tượng dự án không hợp lệ.' }).default('folder'),
});

export const updateProjectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập tên dự án.')
    .max(80, 'Tên dự án tối đa 80 ký tự.')
    .optional(),
  color: hexColorSchema.optional(),
  icon: z.enum(PROJECT_ICONS, { message: 'Biểu tượng dự án không hợp lệ.' }).optional(),
  isArchived: z.boolean({ message: 'Trạng thái lưu trữ không hợp lệ.' }).optional(),
  position: z.number().finite('Vị trí sắp xếp không hợp lệ.').optional(),
});

export const createSectionSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập tên phân mục.')
    .max(80, 'Tên phân mục tối đa 80 ký tự.'),
});

export const updateSectionSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập tên phân mục.')
    .max(80, 'Tên phân mục tối đa 80 ký tự.')
    .optional(),
  position: z.number().finite('Vị trí sắp xếp không hợp lệ.').optional(),
});

export const subtaskDraftInputSchema = z.union([
  z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập tên công việc con.')
    .max(200, 'Tên công việc con tối đa 200 ký tự.'),
  z.object({
    title: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập tên công việc con.')
      .max(200, 'Tên công việc con tối đa 200 ký tự.'),
    dueDate: dateStringSchema.nullable().optional(),
  }),
]);

export const recurrenceRuleSchema = z.enum(['daily', 'weekdays', 'weekly', 'monthly'], {
  message: 'Chu kỳ lặp lại không hợp lệ.',
});

export const recurrenceIntervalSchema = z
  .number({ message: 'Khoảng lặp lại không hợp lệ.' })
  .int('Khoảng lặp lại phải là số nguyên.')
  .min(1, 'Khoảng lặp lại tối thiểu là 1.')
  .max(30, 'Khoảng lặp lại tối đa là 30.');

export const createTagSchema = z.object({
  name: z.string().trim().min(1, 'Vui lòng nhập tên nhãn.').max(40, 'Tên nhãn tối đa 40 ký tự.'),
  color: hexColorSchema.default('#64748B'),
});

export const updateTagSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập tên nhãn.')
    .max(40, 'Tên nhãn tối đa 40 ký tự.')
    .optional(),
  color: hexColorSchema.optional(),
});

export const createTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập tiêu đề công việc.')
    .max(200, 'Tiêu đề công việc tối đa 200 ký tự.'),
  description: z.string().max(2000, 'Mô tả công việc tối đa 2000 ký tự.').default(''),
  parentTaskId: uuidRefSchema('công việc cha').nullable().optional(),
  projectId: uuidRefSchema('dự án').nullable().optional(),
  sectionId: uuidRefSchema('phân mục').nullable().optional(),
  dueDate: dateStringSchema.nullable().optional(),
  recurrenceRule: recurrenceRuleSchema.nullable().optional(),
  recurrenceInterval: recurrenceIntervalSchema.optional(),
  tagIds: z.array(uuidRefSchema('nhãn')).max(10, 'Mỗi công việc tối đa 10 nhãn.').optional(),
  priority: z
    .union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)], {
      message: 'Mức độ ưu tiên không hợp lệ.',
    })
    .default(4),
  subtasks: z
    .array(subtaskDraftInputSchema)
    .max(20, 'Chỉ có thể thêm tối đa 20 công việc con mỗi lượt.')
    .optional(),
});

export const updateTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập tiêu đề công việc.')
    .max(200, 'Tiêu đề công việc tối đa 200 ký tự.')
    .optional(),
  description: z.string().max(2000, 'Mô tả công việc tối đa 2000 ký tự.').optional(),
  parentTaskId: uuidRefSchema('công việc cha').nullable().optional(),
  projectId: uuidRefSchema('dự án').nullable().optional(),
  sectionId: uuidRefSchema('phân mục').nullable().optional(),
  dueDate: dateStringSchema.nullable().optional(),
  recurrenceRule: recurrenceRuleSchema.nullable().optional(),
  recurrenceInterval: recurrenceIntervalSchema.optional(),
  tagIds: z.array(uuidRefSchema('nhãn')).max(10, 'Mỗi công việc tối đa 10 nhãn.').optional(),
  priority: z
    .union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)], {
      message: 'Mức độ ưu tiên không hợp lệ.',
    })
    .optional(),
  isCompleted: z.boolean({ message: 'Trạng thái hoàn thành không hợp lệ.' }).optional(),
  position: z.number().finite('Vị trí sắp xếp không hợp lệ.').optional(),
});

export const toggleTaskSchema = z.object({
  isCompleted: z.boolean({ message: 'Trạng thái hoàn thành không hợp lệ.' }).optional(),
  cascadeSubtasks: z.boolean().optional(),
  restoreSubtaskIds: z.array(uuidRefSchema('công việc con')).max(200).optional(),
  today: dateStringSchema.optional(),
  deleteSpawnedTaskId: uuidRefSchema('công việc lặp kế tiếp').optional(),
});

export const reorderTaskSchema = z.object({
  taskId: uuidRefSchema('công việc'),
  position: z.number().finite('Vị trí sắp xếp không hợp lệ.'),
  sectionId: uuidRefSchema('phân mục').nullable().optional(),
});

export const aiChatMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1, 'Nội dung tin nhắn không được để trống.').max(2000),
});

export const aiParseNoteSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập nội dung ghi chú.')
    .max(2000, 'Ghi chú tối đa 2000 ký tự.'),
  today: dateStringSchema,
  history: z.array(aiChatMessageSchema).max(10).optional(),
});

export const aiProposedTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(2000).default(''),
  projectId: z.string().uuid().nullable().default(null),
  suggestedProjectName: z.string().trim().max(80).nullable().default(null),
  sectionId: z.string().uuid().nullable().default(null),
  dueDate: dateStringSchema.nullable().default(null),
  recurrenceRule: recurrenceRuleSchema.nullable().default(null),
  recurrenceInterval: recurrenceIntervalSchema.default(1),
  tagIds: z.array(z.string().uuid()).max(10).default([]),
  suggestedTagNames: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  subtasks: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
  priority: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).default(4),
  isCompleted: z.boolean().default(false),
});

export const batchTaskItemSchema = createTaskSchema.extend({
  suggestedProjectName: z.string().trim().max(80).nullable().optional(),
  suggestedTagNames: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
  isCompleted: z.boolean().default(false),
});

export const batchCreateTasksSchema = z.object({
  tasks: z
    .array(batchTaskItemSchema)
    .min(1, 'Cần có ít nhất 1 công việc để lưu.')
    .max(20, 'Chỉ có thể thêm tối đa 20 công việc mỗi lượt.'),
});

export const updateProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập họ và tên.')
    .max(80, 'Họ và tên tối đa 80 ký tự.'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại.'),
  newPassword: z
    .string()
    .min(6, 'Mật khẩu mới cần có ít nhất 6 ký tự.')
    .max(100, 'Mật khẩu tối đa 100 ký tự.'),
  revokeOtherSessions: z.boolean().optional().default(true),
});

export const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Vui lòng nhập mật khẩu để xác nhận xóa tài khoản.'),
});

export const bulkDueDateSchema = z.object({
  items: z
    .array(
      z.object({
        taskId: uuidRefSchema('công việc'),
        dueDate: dateStringSchema.nullable(),
      }),
    )
    .min(1, 'Cần ít nhất 1 công việc để cập nhật.')
    .max(200, 'Chỉ có thể cập nhật tối đa 200 công việc mỗi lượt.'),
});

export const bulkTaskIdsSchema = z
  .array(uuidRefSchema('công việc'))
  .min(1, 'Vui lòng chọn ít nhất 1 công việc.')
  .max(100, 'Chỉ có thể thao tác tối đa 100 công việc mỗi lượt.');

export const bulkTaskActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('complete'),
    taskIds: bulkTaskIdsSchema,
    today: dateStringSchema.optional(),
  }),
  z.object({
    action: z.literal('reopen'),
    taskIds: bulkTaskIdsSchema,
  }),
  z.object({
    action: z.literal('set_due_date'),
    taskIds: bulkTaskIdsSchema,
    dueDate: dateStringSchema.nullable(),
  }),
  z.object({
    action: z.literal('set_priority'),
    taskIds: bulkTaskIdsSchema,
    priority: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)], {
      message: 'Mức độ ưu tiên không hợp lệ.',
    }),
  }),
  z.object({
    action: z.literal('move_project'),
    taskIds: bulkTaskIdsSchema,
    projectId: uuidRefSchema('dự án').nullable(),
    sectionId: uuidRefSchema('phân mục').nullable().optional(),
  }),
  z.object({
    action: z.literal('add_tags'),
    taskIds: bulkTaskIdsSchema,
    tagIds: z
      .array(uuidRefSchema('nhãn'))
      .min(1, 'Vui lòng chọn ít nhất 1 nhãn.')
      .max(10, 'Mỗi công việc tối đa 10 nhãn.'),
  }),
  z.object({
    action: z.literal('remove_tags'),
    taskIds: bulkTaskIdsSchema,
    tagIds: z
      .array(uuidRefSchema('nhãn'))
      .min(1, 'Vui lòng chọn ít nhất 1 nhãn.')
      .max(10, 'Mỗi công việc tối đa 10 nhãn.'),
  }),
  z.object({
    action: z.literal('delete'),
    taskIds: bulkTaskIdsSchema,
  }),
]);

export const upgradePlanSchema = z.object({
  plan: z.enum(['free', 'pro', 'max'], { message: 'Gói dịch vụ không hợp lệ.' }),
});

export const createFocusSessionSchema = z
  .object({
    taskId: uuidRefSchema('công việc').nullable().optional().default(null),
    mode: z.enum(FOCUS_MODES).default('focus'),
    plannedSeconds: z.number().int().min(60).max(7200),
    actualSeconds: z.number().int().min(60).max(7200),
    status: z.enum(['completed', 'abandoned']).default('completed'),
    startedAt: z.string().datetime(),
    endedAt: z.string().datetime(),
  })
  .refine((v) => new Date(v.endedAt).getTime() >= new Date(v.startedAt).getTime(), {
    message: 'Thời gian kết thúc phải sau thời gian bắt đầu.',
    path: ['endedAt'],
  });

export const analyticsQuerySchema = z.object({
  range: z.enum(ANALYTICS_RANGES).default('7d'),
  today: dateStringSchema.optional(),
  tzOffset: z.coerce.number().int().min(-840).max(840).default(0),
});

const importIdSchema = z.string().trim().min(1).max(64);

export const importDataBundleSchema = z.object({
  version: z.literal(1, {
    errorMap: () => ({
      message: 'Phiên bản tệp sao lưu không được hỗ trợ (chỉ hỗ trợ phiên bản 1).',
    }),
  }),
  exportedAt: z.string().optional(),
  source: z.literal('solva').optional(),
  projects: z
    .array(
      z.object({
        id: importIdSchema,
        name: z.string().trim().min(1).max(80),
        color: hexColorSchema.default('#64748B'),
        icon: z.enum(PROJECT_ICONS).default('folder'),
        isArchived: z.boolean().default(false),
        position: z.number().finite().default(1000),
      }),
    )
    .max(50, 'Tối đa 50 dự án trong một tệp sao lưu.')
    .default([]),
  sections: z
    .array(
      z.object({
        id: importIdSchema,
        projectId: importIdSchema,
        name: z.string().trim().min(1).max(80),
        position: z.number().finite().default(1000),
      }),
    )
    .max(200, 'Tối đa 200 phân mục trong một tệp sao lưu.')
    .default([]),
  tags: z
    .array(
      z.object({
        id: importIdSchema,
        name: z.string().trim().min(1).max(40),
        color: hexColorSchema.default('#64748B'),
      }),
    )
    .max(100, 'Tối đa 100 nhãn trong một tệp sao lưu.')
    .default([]),
  tasks: z
    .array(
      z.object({
        id: importIdSchema,
        parentTaskId: importIdSchema.nullable().default(null),
        projectId: importIdSchema.nullable().default(null),
        sectionId: importIdSchema.nullable().default(null),
        title: z.string().trim().min(1).max(200),
        description: z.string().max(2000).default(''),
        dueDate: dateStringSchema.nullable().default(null),
        recurrenceRule: recurrenceRuleSchema.nullable().default(null),
        recurrenceInterval: recurrenceIntervalSchema.default(1),
        priority: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).default(4),
        isCompleted: z.boolean().default(false),
        completedAt: z.string().datetime().nullable().default(null),
        position: z.number().finite().default(1000),
        tagIds: z.array(importIdSchema).max(10).default([]),
      }),
    )
    .max(500, 'Tối đa 500 công việc trong một tệp sao lưu.')
    .default([]),
});
