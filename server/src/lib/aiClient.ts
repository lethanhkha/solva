import type { AiChatMessage, AiParseResponseDto, AiProposedTaskDto, TaskPriority } from '@solva/shared';

interface ProviderConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface ProjectContextItem {
  id: string;
  name: string;
}

export interface SectionContextItem {
  id: string;
  projectId: string;
  name: string;
}

export function getAiConfig(): { enabled: boolean; model: string | null } {
  const apiKey = process.env.AI_API_KEY?.trim() ?? '';
  const model = process.env.AI_MODEL?.trim() || 'qwen-3.8-27b';
  return {
    enabled: Boolean(apiKey),
    model: apiKey ? model : null,
  };
}

function resolveProviders(): ProviderConfig[] {
  const providers: ProviderConfig[] = [];
  const primaryKey = process.env.AI_API_KEY?.trim();
  if (primaryKey) {
    providers.push({
      baseUrl: (process.env.AI_BASE_URL?.trim() || 'https://api.cerebras.ai/v1').replace(/\/+$/, ''),
      apiKey: primaryKey,
      model: process.env.AI_MODEL?.trim() || 'qwen-3.8-27b',
    });
  }

  const fallbackKey = process.env.AI_FALLBACK_API_KEY?.trim();
  if (fallbackKey) {
    providers.push({
      baseUrl: (
        process.env.AI_FALLBACK_BASE_URL?.trim() ||
        process.env.AI_BASE_URL?.trim() ||
        'https://api.cerebras.ai/v1'
      ).replace(/\/+$/, ''),
      apiKey: fallbackKey,
      model: process.env.AI_FALLBACK_MODEL?.trim() || 'gpt-oss-120b',
    });
  }
  return providers;
}

function buildSystemPrompt(
  today: string,
  projects: ProjectContextItem[],
  sections: SectionContextItem[],
): string {
  const projectLines =
    projects.length > 0
      ? projects.map((p) => `- ${p.id}: ${p.name}`).join('\n')
      : '(Chưa có dự án nào)';

  const sectionLines =
    sections.length > 0
      ? sections.map((s) => `- ${s.id} (thuộc project ${s.projectId}): ${s.name}`).join('\n')
      : '(Không có)';

  return `Bạn là trợ lý phân tích ghi chú của ứng dụng quản lý công việc Solva.
Nhiệm vụ: đọc ghi chú tự nhiên của người dùng và tách thành danh sách công việc có cấu trúc.

Ngày hôm nay: ${today} (định dạng YYYY-MM-DD).
Danh sách Dự án hiện có của người dùng:
${projectLines}

Danh sách Phân mục (Sections) hiện có:
${sectionLines}

Quy tắc bắt buộc:
1. Chỉ trả về duy nhất 1 JSON object hợp lệ, KHÔNG giải thích thêm ngoài JSON.
2. Cấu trúc JSON:
{
  "reply": "Câu trả lời ngắn gọn bằng tiếng Việt xác nhận đã tách được gì",
  "tasks": [
    {
      "title": "Tên công việc ngắn gọn, rõ ràng (1-200 ký tự)",
      "description": "Ghi chú chi tiết nếu có, nếu không để chuỗi rỗng",
      "projectId": "UUID dự án khớp nhất hoặc null để vào Inbox",
      "sectionId": "UUID phân mục khớp nhất (phải thuộc projectId) hoặc null",
      "dueDate": "YYYY-MM-DD tính từ hôm nay (${today}) hoặc null nếu không nhắc đến thời gian",
      "priority": 1 | 2 | 3 | 4 (1=Cao/Gấp, 2=Trung bình, 3=Thấp, 4=Bình thường/Mặc định)
    }
  ]
}
3. Tuyệt đối KHÔNG bịa UUID dự án hoặc phân mục không nằm trong danh sách trên. Nếu không chắc, đặt là null.`;
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const stripped = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(stripped) as Record<string, unknown>;
  } catch {
    const start = stripped.indexOf('{');
    const end = stripped.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(stripped.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('Model returned invalid JSON');
  }
}

function sanitizeTasks(
  rawTasks: unknown,
  projects: ProjectContextItem[],
  sections: SectionContextItem[],
): AiProposedTaskDto[] {
  if (!Array.isArray(rawTasks)) return [];

  const validProjectIds = new Set(projects.map((p) => p.id));
  const sectionMap = new Map(sections.map((s) => [s.id, s.projectId]));

  const result: AiProposedTaskDto[] = [];
  for (const item of rawTasks.slice(0, 20)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const rawTitle = typeof obj.title === 'string' ? obj.title.trim() : '';
    if (!rawTitle) continue;

    const title = rawTitle.slice(0, 200);
    const description =
      typeof obj.description === 'string' ? obj.description.trim().slice(0, 2000) : '';

    const candidateProj = typeof obj.projectId === 'string' ? obj.projectId.trim() : '';
    const projectId = validProjectIds.has(candidateProj) ? candidateProj : null;

    const candidateSec = typeof obj.sectionId === 'string' ? obj.sectionId.trim() : '';
    const secOwnerProj = sectionMap.get(candidateSec);
    const sectionId = projectId && secOwnerProj === projectId ? candidateSec : null;

    const rawDue = typeof obj.dueDate === 'string' ? obj.dueDate.trim() : '';
    const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDue) ? rawDue : null;

    const rawPrio = Number(obj.priority);
    const priority: TaskPriority =
      rawPrio === 1 || rawPrio === 2 || rawPrio === 3 || rawPrio === 4 ? rawPrio : 4;

    result.push({
      title,
      description,
      projectId,
      sectionId,
      dueDate,
      priority,
    });
  }

  return result;
}

export class AiServiceError extends Error {
  constructor(
    public readonly status: 502 | 503 | 429,
    message: string,
  ) {
    super(message);
  }
}

export async function parseNoteWithAi(params: {
  message: string;
  today: string;
  history?: AiChatMessage[];
  projects: ProjectContextItem[];
  sections: SectionContextItem[];
  fetchImpl?: typeof fetch;
}): Promise<AiParseResponseDto> {
  const providers = resolveProviders();
  if (providers.length === 0) {
    throw new AiServiceError(503, 'Chưa cấu hình AI_API_KEY trên máy chủ.');
  }

  const fetchFn = params.fetchImpl ?? fetch;
  const systemPrompt = buildSystemPrompt(params.today, params.projects, params.sections);
  const messages = [
    { role: 'system', content: systemPrompt },
    ...(params.history ?? []).map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: params.message },
  ];

  let lastStatus = 502;
  let lastErrorMsg = 'Không thể kết nối tới dịch vụ AI.';

  for (const provider of providers) {
    try {
      const res = await fetchFn(`${provider.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${provider.apiKey}`,
        },
        body: JSON.stringify({
          model: provider.model,
          temperature: 0.1,
          response_format: { type: 'json_object' },
          messages,
        }),
        signal: AbortSignal.timeout(25_000),
      });

      if (res.status === 429) {
        lastStatus = 429;
        lastErrorMsg = 'Dịch vụ AI đang quá tải hoặc chạm giới hạn tạm thời. Vui lòng thử lại sau.';
        continue;
      }

      if (!res.ok) {
        lastStatus = 502;
        const errText = await res.text().catch(() => '');
        lastErrorMsg = `Dịch vụ AI trả về lỗi (${res.status}).`;
        console.error('[aiClient] Provider error:', provider.model, res.status, errText.slice(0, 300));
        continue;
      }

      const payload = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = payload.choices?.[0]?.message?.content;
      if (!content) {
        lastStatus = 502;
        lastErrorMsg = 'AI không trả về nội dung hợp lệ.';
        continue;
      }

      const parsed = extractJsonObject(content);
      const tasks = sanitizeTasks(parsed.tasks, params.projects, params.sections);
      const reply =
        typeof parsed.reply === 'string' && parsed.reply.trim()
          ? parsed.reply.trim()
          : tasks.length > 0
            ? `Đã phân tích được ${tasks.length} công việc từ ghi chú của bạn.`
            : 'Chưa nhận diện được công việc cụ thể nào từ ghi chú này.';

      return {
        reply,
        tasks,
        model: provider.model,
      };
    } catch (err) {
      lastStatus = 502;
      lastErrorMsg = 'Lỗi kết nối hoặc phân tích phản hồi từ AI.';
      console.error('[aiClient] Request failed:', provider.model, err);
    }
  }

  throw new AiServiceError(lastStatus as 429 | 502, lastErrorMsg);
}
