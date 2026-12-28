import { useWorkspace } from '../../app/WorkspaceContext.js';
import { Modal } from '../../components/ui/Modal.js';

const SHORTCUTS = [
  { keys: ['Q'], label: 'Thêm công việc nhanh' },
  { keys: ['F'], label: 'Mở chế độ tập trung (Pomodoro)' },
  { keys: ['A'], label: 'Mở trợ lý Ghi chú AI' },
  { keys: ['⌘K', 'Ctrl K'], label: 'Tìm kiếm & bảng lệnh nhanh' },
  { keys: ['Ctrl \\'], label: 'Thu gọn / mở rộng thanh bên' },
  { keys: ['?'], label: 'Mở bảng phím tắt này' },
  { keys: ['⌘Enter', 'Ctrl Enter'], label: 'Lưu biểu mẫu đang mở' },
  { keys: ['Esc'], label: 'Đóng hộp thoại / bảng chi tiết' },
];

export function ShortcutsModal() {
  const { shortcutsHelpOpen, setShortcutsHelpOpen } = useWorkspace();

  return (
    <Modal
      open={shortcutsHelpOpen}
      onClose={() => setShortcutsHelpOpen(false)}
      title="Phím tắt bàn phím"
      maxWidthClass="max-w-md"
    >
      <div className="divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        {SHORTCUTS.map((item) => (
          <div key={item.label} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
            <span className="text-[13px] text-[var(--text-primary)]">{item.label}</span>
            <div className="flex shrink-0 items-center gap-1">
              {item.keys.map((k, idx) => (
                <span key={k} className="inline-flex items-center gap-1">
                  {idx > 0 && <span className="text-[11px] text-[var(--text-muted)]">/</span>}
                  <kbd className="kbd-badge">{k}</kbd>
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
