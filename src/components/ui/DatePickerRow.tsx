import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, formatCompactDateLabel, formatDateLabel, fromDateKey, toDateKey } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';

interface DatePickerRowProps {
  value: string; // YYYY-MM-DD (or '' when unset)
  onChange: (next: string) => void;
  label?: string;
  optional?: boolean;
  emptyLabel?: string;
  allowYearPicker?: boolean;
  hideSteppers?: boolean;
  compact?: boolean;
  surface?: 'default' | 'subtle';
}

const WEEKDAY_SHORT = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];
const MONTH_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function DatePickerRow({
  value,
  onChange,
  label = 'Date',
  optional = false,
  emptyLabel = 'Select',
  allowYearPicker = false,
  hideSteppers = false,
  compact = false,
  surface = 'default',
}: DatePickerRowProps) {
  const { profile } = useAppStore();
  const weekStart = profile.weekStartDay ?? 0;
  const today = toDateKey();
  const hasValue = Boolean(value);
  const activeKey = value || today;

  const [open, setOpen] = useState(false);
  const [pickerView, setPickerView] = useState<'days' | 'months' | 'years'>('days');
  const [openAbove, setOpenAbove] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const [viewMonth, setViewMonth] = useState(() => {
    const d = fromDateKey(hasValue ? activeKey : allowYearPicker ? '1998-01-01' : today);
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  const years = useMemo(() => {
    const current = new Date().getFullYear() + 1;
    const list: number[] = [];
    for (let y = current; y >= 1925; y--) list.push(y);
    return list;
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setPickerView('days');
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setPickerView('days');
      }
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

  const shortDateSub = fromDateKey(activeKey).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });

  const friendlyLabel = hasValue
    ? compact
      ? formatCompactDateLabel(activeKey, today)
      : allowYearPicker
        ? fromDateKey(activeKey).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })
        : formatDateLabel(activeKey, today)
    : emptyLabel;
  const showShortSub =
    !compact &&
    hasValue &&
    !allowYearPicker &&
    (friendlyLabel === 'Today' || friendlyLabel === 'Yesterday' || friendlyLabel === 'Tomorrow');

  const shiftMonth = (delta: number) => {
    haptics.tap();
    const d = new Date(viewMonth.year, viewMonth.month + delta, 1);
    setViewMonth({ year: d.getFullYear(), month: d.getMonth() });
  };

  const toggleOpen = () => {
    haptics.tap();
    if (!open) {
      const d = fromDateKey(hasValue ? activeKey : allowYearPicker ? '1998-01-01' : today);
      setViewMonth({ year: d.getFullYear(), month: d.getMonth() });
      setPickerView(allowYearPicker && !hasValue ? 'years' : 'days');
      const rect = rootRef.current?.getBoundingClientRect();
      if (rect) {
        const spaceBelow = window.innerHeight - rect.bottom;
        setOpenAbove(spaceBelow < 310 && rect.top > spaceBelow);
      }
    } else {
      setPickerView('days');
    }
    setOpen((v) => !v);
  };

  const surfaceCls = surface === 'subtle' ? 'bg-black/25' : 'bg-[#232736]';

  return (
    <div ref={rootRef} className="relative">
      {compact ? (
        <button
          type="button"
          onClick={toggleOpen}
          aria-expanded={open}
          aria-label="Select date"
          className={`flex h-11 w-full items-center gap-2 rounded-xl px-3 text-left transition-colors hover:bg-[#2A2F42] active:scale-[0.99] ${surfaceCls}`}
        >
          <Calendar className="h-3.5 w-3.5 shrink-0 text-[#A78BFA]" />
          <span
            className={`truncate text-xs font-semibold ${
              hasValue ? 'text-white' : 'font-normal text-zinc-500'
            }`}
          >
            {friendlyLabel}
          </span>
          <ChevronDown
            className={`ml-auto h-3.5 w-3.5 shrink-0 text-zinc-500 transition-transform duration-150 ${
              open ? 'rotate-180 text-white' : ''
            }`}
          />
        </button>
      ) : (
        <div className={`flex h-12 items-center justify-between gap-2 rounded-xl px-2.5 ${surfaceCls}`}>
          <button
            type="button"
            onClick={toggleOpen}
            aria-expanded={open}
            className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-xl px-2 text-left transition-colors hover:bg-white/[0.06] active:scale-[0.99]"
          >
            <Calendar className="h-4 w-4 shrink-0 text-[#A78BFA]" />
            {label && (
              <span className="shrink-0 text-[11px] font-medium text-zinc-400">
                {label}
                {optional && !hasValue && (
                  <span className="ml-1 text-[10px] font-normal text-zinc-600">optional</span>
                )}
              </span>
            )}
            <span
              className={`truncate text-xs font-semibold ${
                hasValue ? 'text-white' : 'font-normal text-zinc-500'
              }`}
            >
              {friendlyLabel}
            </span>
            {showShortSub && (
              <span className="tabular shrink-0 text-[11px] text-zinc-500">{shortDateSub}</span>
            )}
            <ChevronDown
              className={`ml-auto h-3.5 w-3.5 shrink-0 text-zinc-500 transition-transform duration-150 ${
                open ? 'rotate-180 text-white' : ''
              }`}
            />
          </button>

          {!hideSteppers && (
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
          )}
        </div>
      )}

      {open && (
        <div
          className={`absolute z-40 rounded-2xl bg-[#222636] p-3 shadow-[0_18px_44px_rgba(0,0,0,0.75)] ring-1 ring-white/[0.06] ${
            compact ? 'left-0 w-[280px] max-w-[calc(100vw-2rem)]' : 'right-0 left-0'
          } ${
            openAbove ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          <div className="mb-2.5 flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 active:scale-95 hover:bg-white/[0.12] hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            {/* Pressable Month and Year buttons (keep clean look, fast jump anywhere) */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  setPickerView((v) => (v === 'months' ? 'days' : 'months'));
                }}
                className={`rounded-lg px-2 py-1 text-xs font-semibold transition-colors active:scale-95 ${
                  pickerView === 'months'
                    ? 'bg-[#7C6CF6]/25 text-white'
                    : 'text-white hover:bg-white/[0.08]'
                }`}
              >
                {MONTH_FULL[viewMonth.month]}
              </button>
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  setPickerView((v) => (v === 'years' ? 'days' : 'years'));
                }}
                className={`tabular rounded-lg px-2 py-1 text-xs font-semibold transition-colors active:scale-95 ${
                  pickerView === 'years'
                    ? 'bg-[#7C6CF6]/25 text-white'
                    : 'text-zinc-200 hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                {viewMonth.year}
              </button>
              {!allowYearPicker && activeKey !== today && (
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onChange(today);
                    setOpen(false);
                    setPickerView('days');
                  }}
                  className="ml-0.5 rounded-lg bg-[#7C6CF6]/20 px-2 py-0.5 text-[10px] font-semibold text-[#C4B5FD] hover:bg-[#7C6CF6]/30"
                >
                  Today
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 active:scale-95 hover:bg-white/[0.12] hover:text-white"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {pickerView === 'months' ? (
            <div className="grid grid-cols-3 gap-1.5">
              {MONTH_NAMES.map((mName, idx) => {
                const active = idx === viewMonth.month;
                return (
                  <button
                    key={mName}
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      setViewMonth((prev) => ({ ...prev, month: idx }));
                      setPickerView('days');
                    }}
                    className={`rounded-xl py-2.5 text-xs font-semibold active:scale-95 ${
                      active
                        ? 'bg-[#7C6CF6] text-white'
                        : 'bg-white/[0.04] text-zinc-300 hover:bg-white/[0.1] hover:text-white'
                    }`}
                  >
                    {mName}
                  </button>
                );
              })}
            </div>
          ) : pickerView === 'years' ? (
            <div className="no-scrollbar grid max-h-52 grid-cols-4 gap-1 overflow-y-auto">
              {years.map((y) => {
                const active = y === viewMonth.year;
                return (
                  <button
                    key={y}
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      setViewMonth((prev) => ({ ...prev, year: y }));
                      setPickerView('days');
                    }}
                    className={`tabular rounded-xl py-2 text-xs font-semibold active:scale-95 ${
                      active
                        ? 'bg-[#7C6CF6] text-white'
                        : 'bg-white/[0.04] text-zinc-300 hover:bg-white/[0.1] hover:text-white'
                    }`}
                  >
                    {y}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-1 text-center">
              {orderedWeekdays.map((d) => (
                <div key={d} className="py-1 text-[10px] font-medium text-zinc-500">
                  {d}
                </div>
              ))}
              {calendarCells.map((key, idx) => {
                if (!key) return <div key={`empty-${idx}`} />;
                const dayNum = Number(key.slice(-2));
                const isSelected = hasValue && key === activeKey;
                const isToday = key === today;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      onChange(key);
                      setOpen(false);
                      setPickerView('days');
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
          )}
        </div>
      )}
    </div>
  );
}
