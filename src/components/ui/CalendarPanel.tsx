import { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { fromDateKey, toDateKey } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';

interface CalendarPanelProps {
  value: string; // YYYY-MM-DD (or '' when unset)
  onSelect: (dateKey: string) => void;
  allowYearPicker?: boolean;
  markedDates?: Set<string>;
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

/**
 * Shared floating OLED calendar panel with pressable Month & Year grids,
 * configurable weekStartDay, Today jump button, and optional logged-day dots.
 */
export function CalendarPanel({
  value,
  onSelect,
  allowYearPicker = false,
  markedDates,
}: CalendarPanelProps) {
  const { profile } = useAppStore();
  const weekStart = profile.weekStartDay ?? 0;
  const today = toDateKey();
  const hasValue = Boolean(value);
  const activeKey = value || today;

  const [pickerView, setPickerView] = useState<'days' | 'months' | 'years'>(
    allowYearPicker && !hasValue ? 'years' : 'days'
  );
  const [viewMonth, setViewMonth] = useState(() => {
    const d = fromDateKey(hasValue ? activeKey : allowYearPicker ? '1998-01-01' : today);
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [dragX, setDragX] = useState(0);
  const swipeRef = useRef<{ x: number; y: number; horizontal: boolean } | null>(null);
  const suppressDayClick = useRef(false);

  const years = useMemo(() => {
    const current = new Date().getFullYear() + 1;
    const list: number[] = [];
    for (let y = current; y >= 1925; y--) list.push(y);
    return list;
  }, []);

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

  const shiftMonth = (delta: number) => {
    haptics.tap();
    const d = new Date(viewMonth.year, viewMonth.month + delta, 1);
    setViewMonth({ year: d.getFullYear(), month: d.getMonth() });
  };

  return (
    <div>
      <div className="mb-2.5 flex items-center justify-between gap-1">
        <button
          type="button"
          onClick={() => shiftMonth(-1)}
          aria-label="Previous month"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 active:scale-95 hover:bg-white/[0.12] hover:text-white"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        {/* Pressable Month and Year buttons */}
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
                onSelect(today);
              }}
              className="ml-0.5 rounded-lg bg-[#7C6CF6]/20 px-2 py-0.5 text-[0.7rem] font-semibold text-[#C4B5FD] hover:bg-[#7C6CF6]/30"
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
        <div className="select-none overflow-hidden">
          <div className="mb-1 grid grid-cols-7 gap-1 text-center">
            {orderedWeekdays.map((d) => (
              <div key={d} className="py-1 text-[0.7rem] font-medium text-zinc-500">
                {d}
              </div>
            ))}
          </div>
          <div
            className="overflow-hidden rounded-xl"
            style={{ touchAction: 'pan-y' }}
            onPointerDown={(e) => {
              if (!e.isPrimary) return;
              e.stopPropagation();
              suppressDayClick.current = false;
              swipeRef.current = { x: e.clientX, y: e.clientY, horizontal: false };
            }}
            onPointerMove={(e) => {
              const s = swipeRef.current;
              if (!s || !e.isPrimary) return;
              const dx = e.clientX - s.x;
              const dy = e.clientY - s.y;
              if (!s.horizontal) {
                if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.3) {
                  s.horizontal = true;
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // ignore if pointer already released
                  }
                } else {
                  return;
                }
              }
              e.stopPropagation();
              setDragX(Math.max(-52, Math.min(52, dx * 0.45)));
            }}
            onPointerUp={(e) => {
              const s = swipeRef.current;
              swipeRef.current = null;
              setDragX(0);
              if (!s || !e.isPrimary) return;
              const dx = e.clientX - s.x;
              const dy = e.clientY - s.y;
              if (Math.abs(dx) >= 36 && Math.abs(dx) > Math.abs(dy) * 1.2) {
                suppressDayClick.current = true;
                shiftMonth(dx < 0 ? 1 : -1);
              }
            }}
            onPointerCancel={() => {
              swipeRef.current = null;
              setDragX(0);
            }}
          >
            <div
              style={{
                transform: dragX ? `translate3d(${dragX}px, 0, 0)` : undefined,
                transition: dragX === 0 ? 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1)' : undefined,
              }}
              className="grid grid-cols-7 gap-1 text-center"
            >
              {calendarCells.map((key, idx) => {
                if (!key) return <div key={`empty-${idx}`} />;
                const dayNum = Number(key.slice(-2));
                const isSelected = hasValue && key === activeKey;
                const isToday = key === today;
                const isMarked = markedDates?.has(key) ?? false;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      if (suppressDayClick.current) {
                        suppressDayClick.current = false;
                        return;
                      }
                      haptics.tap();
                      onSelect(key);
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
                    {(isMarked || (isToday && !isSelected)) && (
                      <span
                        className={`absolute bottom-1 h-1 w-1 rounded-full ${
                          isSelected
                            ? 'bg-white'
                            : isMarked
                              ? 'bg-[#FF8A3D]'
                              : 'bg-[#A78BFA]'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
