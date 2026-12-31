import {
  importDataBundleSchema,
  type DataImportResultDto,
} from '@solva/shared';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  DatabaseBackup,
  Download,
  FileJson,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { Button } from '../../components/ui/Button.js';
import { apiRequest, getErrorMessage } from '../../lib/apiClient.js';
import { cn } from '../../lib/cn.js';
import { queryKeys } from '../../lib/queryKeys.js';

const MAX_IMPORT_SIZE_BYTES = 1024 * 1024;

type ExportFormat = 'json' | 'csv';

type ParsedBundle = ReturnType<typeof importDataBundleSchema.parse>;

interface PreviewState {
  fileName: string;
  bundle: ParsedBundle;
  projectsCount: number;
  sectionsCount: number;
  tagsCount: number;
  mainTasksCount: number;
  subtasksCount: number;
}

function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getFallbackFilename(format: ExportFormat): string {
  const today = getTodayIsoDate();
  return format === 'json' ? `solva-backup-${today}.json` : `solva-tasks-${today}.csv`;
}

function extractFilename(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim().replace(/^"|"$/g, ''));
    } catch {
      // Fall through to the plain filename parameter.
    }
  }
  const plainMatch = /filename="?([^";]+)"?/i.exec(header);
  if (plainMatch?.[1]) {
    return plainMatch[1].trim();
  }
  return fallback;
}

function formatViDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function buildPreview(fileName: string, bundle: ParsedBundle): PreviewState {
  const taskIds = new Set(bundle.tasks.map((task) => task.id));
  let subtasksCount = 0;
  for (const task of bundle.tasks) {
    if (task.parentTaskId && taskIds.has(task.parentTaskId)) {
      subtasksCount += 1;
    }
  }
  return {
    fileName,
    bundle,
    projectsCount: bundle.projects.length,
    sectionsCount: bundle.sections.length,
    tagsCount: bundle.tags.length,
    mainTasksCount: bundle.tasks.length - subtasksCount,
    subtasksCount,
  };
}

export function DataPortabilityPanel() {
  const { showToast } = useWorkspace();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Export state
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);

  // Import state
  const [parseError, setParseError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<DataImportResultDto | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleExport = async (format: ExportFormat) => {
    setExportingFormat(format);
    try {
      const res = await fetch(`/api/v1/data/export?format=${format}`, {
        credentials: 'include',
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        const message =
          data?.error?.message?.trim() ||
          'Không thể xuất dữ liệu. Vui lòng thử lại sau.';
        showToast({ message, variant: 'error' });
        return;
      }

      const blob = await res.blob();
      const fallbackName = getFallbackFilename(format);
      const fileName = extractFilename(res.headers.get('Content-Disposition'), fallbackName);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      showToast({
        message:
          format === 'json'
            ? 'Đã tải xuống bản sao lưu JSON.'
            : 'Đã tải xuống bảng tính CSV.',
      });
    } catch (err) {
      showToast({
        message: getErrorMessage(err, 'Không thể xuất dữ liệu. Vui lòng thử lại sau.'),
        variant: 'error',
      });
    } finally {
      setExportingFormat(null);
    }
  };

  const processFile = async (file: File) => {
    setParseError(null);
    setPreview(null);
    setImportSummary(null);

    if (file.size > MAX_IMPORT_SIZE_BYTES) {
      setParseError('Tệp sao lưu quá lớn. Dung lượng tối đa cho phép là 1MB.');
      return;
    }

    let raw: unknown;
    try {
      const text = await file.text();
      raw = JSON.parse(text);
    } catch {
      setParseError('Tệp không phải JSON hợp lệ. Vui lòng chọn đúng tệp sao lưu Solva.');
      return;
    }

    const parsed = importDataBundleSchema.safeParse(raw);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setParseError(
        issue?.message
          ? `Tệp sao lưu không hợp lệ: ${issue.message}`
          : 'Tệp sao lưu không đúng định dạng của Solva.',
      );
      return;
    }

    setPreview(buildPreview(file.name, parsed.data));
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processFile(file);
  };

  const handleCancelPreview = () => {
    setPreview(null);
    setParseError(null);
  };

  const handleConfirmImport = async () => {
    if (!preview) return;
    setIsImporting(true);
    setParseError(null);
    try {
      const res = await apiRequest<{ imported: DataImportResultDto }>('/data/import', {
        method: 'POST',
        body: JSON.stringify(preview.bundle),
      });

      const invalidateKeys: ReadonlyArray<readonly unknown[]> = [
        ['projects'],
        queryKeys.tags,
        ['tasks'],
        ['sections'],
        ['analytics'],
        ['search'],
      ];
      await Promise.all(
        invalidateKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );

      setImportSummary(res.imported);
      setPreview(null);
      showToast({ message: 'Đã nhập bản sao lưu thành công.' });
    } catch (err) {
      setParseError(
        getErrorMessage(err, 'Không thể nhập bản sao lưu. Vui lòng thử lại sau.'),
      );
    } finally {
      setIsImporting(false);
    }
  };

  const openFilePicker = () => {
    fileInputRef.current?.click();
  };

  return (
    <div className="space-y-6">
      {/* Xuất dữ liệu */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
        <div className="flex items-center gap-2">
          <Download className="h-4 w-4 text-[var(--accent-primary)]" />
          <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
            Xuất dữ liệu
          </h2>
        </div>
        <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
          Tải xuống bản sao lưu JSON đầy đủ (để khôi phục hoặc chuyển tài khoản) hoặc bảng tính
          CSV mã hóa UTF-8 (mở bằng Excel / Google Sheets).
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={exportingFormat !== null}
            onClick={() => handleExport('json')}
          >
            <FileJson className="h-3.5 w-3.5" />
            {exportingFormat === 'json' ? 'Đang xuất...' : 'Xuất bản sao lưu JSON'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={exportingFormat !== null}
            onClick={() => handleExport('csv')}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            {exportingFormat === 'csv' ? 'Đang xuất...' : 'Xuất bảng tính CSV (Excel)'}
          </Button>
        </div>
      </section>

      {/* Nhập bản sao lưu JSON */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
        <div className="flex items-center gap-2">
          <Upload className="h-4 w-4 text-[var(--accent-primary)]" />
          <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
            Nhập bản sao lưu JSON
          </h2>
        </div>
        <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
          Khôi phục dữ liệu từ tệp sao lưu JSON của Solva. Dung lượng tối đa 1MB.
        </p>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={handleFileChange}
        />

        <div
          role="button"
          tabIndex={0}
          onClick={openFilePicker}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openFilePicker();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setIsDragging(false);
          }}
          onDrop={async (e) => {
            e.preventDefault();
            setIsDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) await processFile(file);
          }}
          className={cn(
            'mt-4 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-6 text-center transition-colors',
            isDragging
              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)]',
          )}
        >
          <DatabaseBackup className="h-6 w-6 text-[var(--text-muted)]" />
          <p className="text-[13px] font-medium text-[var(--text-primary)]">
            Kéo thả tệp JSON vào đây hoặc bấm để chọn tệp
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">
            Chỉ chấp nhận tệp .json, tối đa 1MB
          </p>
        </div>

        {parseError && (
          <p className="mt-3 flex items-start gap-2 rounded-md border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-[12px] text-[var(--danger-text)]">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{parseError}</span>
          </p>
        )}

        {preview && (
          <div className="mt-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
            <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
              Xem trước bản sao lưu
            </h3>

            <div className="mt-2 space-y-1 text-[12px] text-[var(--text-secondary)]">
              <p>
                <span className="text-[var(--text-muted)]">Tệp:</span>{' '}
                <span className="font-medium text-[var(--text-primary)]">
                  {preview.fileName}
                </span>
              </p>
              {preview.bundle.exportedAt && (
                <p>
                  <span className="text-[var(--text-muted)]">Ngày xuất:</span>{' '}
                  {formatViDate(preview.bundle.exportedAt)}
                </p>
              )}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
              {[
                { label: 'Dự án', value: preview.projectsCount },
                { label: 'Phân mục', value: preview.sectionsCount },
                { label: 'Nhãn', value: preview.tagsCount },
                { label: 'Công việc chính', value: preview.mainTasksCount },
                { label: 'Việc con', value: preview.subtasksCount },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
                >
                  <p className="text-[18px] font-semibold leading-tight text-[var(--text-primary)]">
                    {item.value}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">{item.label}</p>
                </div>
              ))}
            </div>

            <p className="mt-3 text-[12px] text-[var(--text-muted)]">
              Nhập dữ liệu sẽ không ghi đè hoặc xóa dữ liệu hiện có. Dự án, phân mục và nhãn trùng
              tên sẽ được tự động gộp.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={isImporting}
                onClick={handleConfirmImport}
              >
                {isImporting ? 'Đang nhập dữ liệu...' : 'Xác nhận nhập dữ liệu'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isImporting}
                onClick={handleCancelPreview}
              >
                Hủy
              </Button>
            </div>
          </div>
        )}

        {importSummary && (
          <div className="mt-4 rounded-lg border border-[var(--success-border)] bg-[var(--success-soft)] p-4">
            <div className="flex items-center gap-2 text-[var(--status-success)]">
              <CheckCircle2 className="h-4 w-4" />
              <h3 className="text-[13px] font-semibold">Nhập bản sao lưu thành công</h3>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-[12px] text-[var(--text-secondary)] sm:grid-cols-4">
              <p>Dự án tạo mới: {importSummary.projectsCreated}</p>
              <p>Dự án dùng lại: {importSummary.projectsReused}</p>
              <p>Phân mục tạo mới: {importSummary.sectionsCreated}</p>
              <p>Phân mục dùng lại: {importSummary.sectionsReused}</p>
              <p>Nhãn tạo mới: {importSummary.tagsCreated}</p>
              <p>Nhãn dùng lại: {importSummary.tagsReused}</p>
              <p>Công việc chính: {importSummary.tasksCreated}</p>
              <p>Việc con: {importSummary.subtasksCreated}</p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
