import type { RecurrenceRule } from '@solva/shared';
import { Repeat } from 'lucide-react';

interface RecurrencePickerProps {
  rule: RecurrenceRule | null;
  interval: number;
  onChange: (rule: RecurrenceRule | null, interval: number) => void;
  id?: string;
}

const RULE_UNIT: Record<Exclude<RecurrenceRule, 'weekdays'>, string> = {
  daily: 'ngày',
  weekly: 'tuần',
  monthly: 'tháng',
};

export function RecurrencePicker({
  rule,
  interval,
  onChange,
  id = 'recurrence-rule',
}: RecurrencePickerProps) {
  const showInterval = rule !== null && rule !== 'weekdays';

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative flex min-w-[160px] flex-1 items-center">
        <Repeat className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
        <select
          id={id}
          aria-label="Lặp lại"
          value={rule ?? ''}
          onChange={(e) => {
            const val = e.target.value as RecurrenceRule | '';
            if (!val) {
              onChange(null, 1);
            } else {
              onChange(val, val === 'weekdays' ? 1 : Math.max(1, interval));
            }
          }}
          className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-8 pr-2 text-[12.5px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
        >
          <option value="">Không lặp lại</option>
          <option value="daily">Hằng ngày</option>
          <option value="weekdays">Thứ 2 – Thứ 6</option>
          <option value="weekly">Hằng tuần</option>
          <option value="monthly">Hằng tháng</option>
        </select>
      </div>

      {showInterval && rule && (
        <label className="inline-flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)]">
          <span>Mỗi</span>
          <input
            type="number"
            min={1}
            max={30}
            value={interval}
            onChange={(e) => {
              const num = Math.max(1, Math.min(30, Math.floor(Number(e.target.value) || 1)));
              onChange(rule, num);
            }}
            className="h-8 w-14 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-center font-mono-tabular text-[12px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
          <span>{RULE_UNIT[rule]}</span>
        </label>
      )}
    </div>
  );
}
