import { useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, formatDateLabel, fromDateKey, toDateKey } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';

interface DatePickerRowProps {
  value: string; // YYYY-MM-DD
  onChange: (next: string) => void;
}

const WEEKDAY_SHORT = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function DatePickerRow({ value, onChange }: DatePickerRowProps) {
  const { profile } = useAppStore();
  const weekStart = profile.weekStartDay ?? 0;
  const today = toDateKey();
  const activeKey = value || today;

  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState(() => {
    const d = fromDateKey(activeKey);
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  const orderedWeekdays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => WEEKDAY_SHORT[(weekStart + i) % 7]!),
    [weekStart]
  );

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewMonth.year, viewMonth.month, 1);
    const daysInMonth = new Date(viewMonth.year, viewMonth.month + 1, 0).getDate();
    const leading = (firstOfMonth.getDay() - weekStart + 7) % 7;
    const cells: (string | null)[] = [];
    for (let i = 0; i < leading; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push(toDateKey(new Date(viewMonth.year, viewMonth.month, day)));
    }
    return cells;
  }, [viewMonth, weekStart]);

  const monthTitle = new Date(viewMonth.year, viewMonth.month, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const shortDateSub = fromDateKey(activeKey).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });

  const friendlyLabel = formatDateLabel(activeKey, today);
  const showShortSub =
    friendlyLabel === 'Today' || friendlyLabel === 'Yesterday' || friendlyLabel === 'Tomorrow';

  const shiftMonth = (delta: number) => {
    haptics.tap();
    const d = new Date(viewMonth.year, viewMonth.month + delta, 1);
    setViewMonth({ year: d.getFullYear(), month: d.getMonth() });
  };

  const toggleOpen = () => {
    haptics.tap();
    if (!open) {
      const d = fromDateKey(activeKey);
      setViewMonth({ year: d.getFullYear(), month: d.getMonth() });
    }
    setOpen((v) => !v);
  };

  return (
    <div className="rounded-2xl bg-[#1E2230] px-3 py-2.5">
      <div className="flex h-8 items-center justify-between gap-2">
        <button
          type="button"
          onClick={toggleOpen}
          className="flex min-w-0 items-center gap-2 rounded-xl px-1 py-1 text-left active:scale-[0.98]"
        >
          <Calendar className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
          <span className="text-[11px] font-medium text-zinc-400">Date</span>
          <span className="truncate text-xs font-semibold text-white">{friendlyLabel}</span>
          {showShortSub && (
            <span className="tabular text-[11px] text-zinc-500">{shortDateSub}</span>
          )}
        </button>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onChange(addDays(activeKey, -1));
            }}
            aria-label="Previous day"
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 active:scale-95 hover:bg-white/[0.12] hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onChange(addDays(activeKey, 1));
            }}
            aria-label="Next day"
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 active:scale-95 hover:bg-white/[0.12] hover:text-white"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {open && (
        <div className="mt-2.5 space-y-2 border-t border-white/[0.06] pt-2.5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.06] text-zinc-300 active:scale-95 hover:text-white"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>

            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-white">{monthTitle}</span>
              {activeKey !== today && (
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onChange(today);
                    setOpen(false);
                  }}
                  className="rounded-lg bg-white/[0.08] px-2 py-0.5 text-[10px] font-semibold text-zinc-200 hover:bg-white/15"
                >
                  Today
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.06] text-zinc-300 active:scale-95 hover:text-white"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {orderedWeekdays.map((d) => (
              <div key={d} className="py-0.5 text-[10px] font-medium text-zinc-500">
                {d}
              </div>
            ))}
            {calendarCells.map((key, idx) => {
              if (!key) return <div key={`empty-${idx}`} />;
              const dayNum = Number(key.slice(-2));
              const isSelected = key === activeKey;
              const isToday = key === today;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onChange(key);
                    setOpen(false);
                  }}
                  className={`tabular flex h-8 items-center justify-center rounded-xl text-xs font-medium active:scale-95 ${
                    isSelected
                      ? 'bg-[#7C6CF6] font-semibold text-white'
                      : isToday
                        ? 'bg-white/[0.1] font-semibold text-white'
                        : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  {dayNum}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
