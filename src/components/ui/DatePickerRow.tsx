import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, formatDateLabel, fromDateKey, toDateKey } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';

interface DatePickerRowProps {
  value: string; // YYYY-MM-DD
  onChange: (next: string) => void;
  label?: string;
  surface?: 'default' | 'subtle';
}

const WEEKDAY_SHORT = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function DatePickerRow({
  value,
  onChange,
  label = 'Date',
  surface = 'default',
}: DatePickerRowProps) {
  const { profile } = useAppStore();
  const weekStart = profile.weekStartDay ?? 0;
  const today = toDateKey();
  const activeKey = value || today;

  const [open, setOpen] = useState(false);
  const [openAbove, setOpenAbove] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const [viewMonth, setViewMonth] = useState(() => {
    const d = fromDateKey(activeKey);
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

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
      const rect = rootRef.current?.getBoundingClientRect();
      if (rect) {
        const spaceBelow = window.innerHeight - rect.bottom;
        setOpenAbove(spaceBelow < 300 && rect.top > spaceBelow);
      }
    }
    setOpen((v) => !v);
  };

  const surfaceCls = surface === 'subtle' ? 'bg-black/25' : 'bg-[#1E2230]';

  return (
    <div ref={rootRef} className="relative">
      <div className={`flex h-12 items-center justify-between gap-2 rounded-2xl px-2.5 ${surfaceCls}`}>
        <button
          type="button"
          onClick={toggleOpen}
          aria-expanded={open}
          className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-xl px-2 text-left transition-colors hover:bg-white/[0.06] active:scale-[0.99]"
        >
          <Calendar className="h-4 w-4 shrink-0 text-[#A78BFA]" />
          {label && (
            <span className="shrink-0 text-[11px] font-medium text-zinc-400">{label}</span>
          )}
          <span className="truncate text-xs font-semibold text-white">{friendlyLabel}</span>
          {showShortSub && (
            <span className="tabular shrink-0 text-[11px] text-zinc-500">{shortDateSub}</span>
          )}
          <ChevronDown
            className={`ml-auto h-3.5 w-3.5 shrink-0 text-zinc-500 transition-transform duration-150 ${
              open ? 'rotate-180 text-white' : ''
            }`}
          />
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
        <div
          className={`absolute right-0 left-0 z-40 rounded-2xl bg-[#222636] p-3 shadow-[0_18px_44px_rgba(0,0,0,0.75)] ring-1 ring-white/[0.06] ${
            openAbove ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          <div className="mb-2.5 flex items-center justify-between">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 active:scale-95 hover:bg-white/[0.12] hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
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
                  className="rounded-lg bg-[#7C6CF6]/20 px-2 py-0.5 text-[10px] font-semibold text-[#C4B5FD] hover:bg-[#7C6CF6]/30"
                >
                  Today
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 active:scale-95 hover:bg-white/[0.12] hover:text-white"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {orderedWeekdays.map((d) => (
              <div key={d} className="py-1 text-[10px] font-medium text-zinc-500">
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
                  className={`tabular relative flex h-8 items-center justify-center rounded-xl text-xs font-medium active:scale-95 ${
                    isSelected
                      ? 'bg-[#7C6CF6] font-semibold text-white'
                      : isToday
                        ? 'bg-white/[0.1] font-semibold text-white'
                        : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  {dayNum}
                  {isToday && !isSelected && (
                    <span className="absolute bottom-1 h-1 w-1 rounded-full bg-[#A78BFA]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
