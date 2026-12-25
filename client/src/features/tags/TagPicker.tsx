import { PROJECT_COLORS } from '@solva/shared';
import { Check, Plus, Tag, X } from 'lucide-react';
import { useState } from 'react';
import { ApiClientError } from '../../lib/apiClient.js';
import { cn } from '../../lib/cn.js';
import { useTagMutations, useTags } from './useTags.js';

interface TagPickerProps {
  selectedTagIds: string[];
  onChange: (nextIds: string[]) => void;
}

export function TagPicker({ selectedTagIds, onChange }: TagPickerProps) {
  const { data: tags = [] } = useTags();
  const { createTag } = useTagMutations();
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<string>(PROJECT_COLORS[1]?.value ?? '#2563EB');
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const toggleTag = (tagId: string) => {
    if (selectedTagIds.includes(tagId)) {
      onChange(selectedTagIds.filter((id) => id !== tagId));
    } else if (selectedTagIds.length < 10) {
      onChange([...selectedTagIds, tagId]);
    }
  };

  const handleQuickCreate = async () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    setErrMsg(null);
    try {
      const res = await createTag.mutateAsync({ name: trimmed, color: newColor });
      if (selectedTagIds.length < 10) {
        onChange([...selectedTagIds, res.tag.id]);
      }
      setNewName('');
      setCreating(false);
    } catch (err) {
      setErrMsg(err instanceof ApiClientError ? err.message : 'Không thể tạo nhãn.');
    }
  };

  const selectedTags = tags.filter((t) => selectedTagIds.includes(t.id));

  return (
    <div className="space-y-2">
      {selectedTags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedTags.map((t) => (
            <span
              key={t.id}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--text-primary)]"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: t.color }}
              />
              <span>{t.name}</span>
              <button
                type="button"
                aria-label={`Gỡ nhãn ${t.name}`}
                onClick={() => toggleTag(t.id)}
                className="ml-0.5 rounded-full text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        {tags.map((t) => {
          const active = selectedTagIds.includes(t.id);
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => toggleTag(t.id)}
              aria-pressed={active}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11.5px] transition-colors cursor-pointer',
                active
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] font-medium text-[var(--accent-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
              )}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: t.color }}
              />
              <span>{t.name}</span>
              {active && <Check className="h-3 w-3" />}
            </button>
          );
        })}

        {!creating && (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="inline-flex items-center gap-1 rounded-full border border-dashed border-[var(--border-subtle)] px-2 py-0.5 text-[11.5px] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--accent-primary)] cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            <span>Tạo nhãn</span>
          </button>
        )}
      </div>

      {creating && (
        <div className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
          <div className="flex items-center gap-1.5">
            <Tag className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
            <input
              type="text"
              autoFocus
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                if (errMsg) setErrMsg(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleQuickCreate();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  setCreating(false);
                }
              }}
              placeholder="Tên nhãn mới..."
              className="h-7 flex-1 bg-transparent px-1 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <button
              type="button"
              disabled={!newName.trim() || createTag.isPending}
              onClick={() => void handleQuickCreate()}
              className="rounded px-2 py-0.5 text-[11px] font-medium text-[var(--accent-primary)] hover:bg-[var(--accent-soft)] cursor-pointer disabled:opacity-50"
            >
              Thêm
            </button>
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              aria-label="Đóng tạo nhãn"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {PROJECT_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                aria-label={`Chọn màu ${c.name}`}
                onClick={() => setNewColor(c.value)}
                className={cn(
                  'h-4 w-4 rounded-full transition-transform cursor-pointer',
                  newColor === c.value && 'ring-2 ring-[var(--text-primary)] ring-offset-1',
                )}
                style={{ backgroundColor: c.value }}
              />
            ))}
          </div>
          {errMsg && <p className="text-[11px] text-[var(--status-danger)]">{errMsg}</p>}
        </div>
      )}
    </div>
  );
}
