import { useMemo, useRef } from 'react';
import { Check, ChevronLeft, ChevronRight, Pencil, RotateCcw } from 'lucide-react';
import { addDays, fromDateKey, toDateKey } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import type { NavTabId } from '@/types/dashboard';

interface DateHeaderProps {
  activeTab: NavTabId;
  editingGrid: boolean;
  onToggleEditGrid: () => void;
}

const WEEKDAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const TAB_TITLES: Partial<Record<NavTabId, string>> = {
  recipes: 'Recipes',
  settings: 'More',
};

export function DateHeader({ activeTab, editingGrid, onToggleEditGrid }: DateHeaderProps) {
  const { selectedDate, setSelectedDate, foodLogs, profile } = useAppStore();
  const today = toDateKey();
  const isToday = selectedDate === today;
  const weekStartDay = profile.weekStartDay ?? 0;
  const weekSwipeX = useRef<number | null>(null);

  const weekDays = useMemo(() => {
    const sel = fromDateKey(selectedDate);
    const offset = (sel.getDay() - weekStartDay + 7) % 7;
    const startOfWeek = addDays(selectedDate, -offset);
    return Array.from({ length: 7 }, (_, i) => {
      const key = addDays(startOfWeek, i);
      const d = fromDateKey(key);
      return {
        key,
        letter: WEEKDAY_LETTER[d.getDay()] ?? '',
        dayNum: d.getDate(),
      };
    });
  }, [selectedDate, weekStartDay]);

  const loggedDateSet = useMemo(
    () => new Set(foodLogs.map((l) => l.date)),
    [foodLogs]
  );

  const monthLabel = useMemo(() => {
    return fromDateKey(selectedDate).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });
  }, [selectedDate]);

  const showCalendar =
    activeTab === 'dashboard' ||
    activeTab === 'log' ||
    activeTab === 'nutrients' ||
    activeTab === 'body';

  if (activeTab === 'dashboard' && editingGrid) {
    return (
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-black">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <Pencil className="h-4 w-4 text-[#5B8DEF]" />
            <span className="text-sm font-semibold text-white">Edit Dashboard</span>
          </div>
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onToggleEditGrid();
            }}
            className="flex items-center gap-1 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-black transition duration-100 active:scale-95"
          >
            <Check className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>Done</span>
          </button>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-black">
      <div className="mx-auto max-w-2xl px-3.5 pt-2 pb-2">
        {/* Fixed-height top row (zero layout shift) */}
        <div className="flex h-9 items-center justify-between gap-2">
          {showCalendar ? (
            <span className="truncate text-[15px] leading-none font-semibold tracking-tight text-white">
              {monthLabel}
            </span>
          ) : (
            <span className="text-[15px] leading-none font-semibold tracking-tight text-white">
              {TAB_TITLES[activeTab] ?? ''}
            </span>
          )}

          <div className="flex shrink-0 items-center gap-1.5">
            {showCalendar && (
              <button
                type="button"
                tabIndex={isToday ? -1 : 0}
                aria-hidden={isToday}
                title="Jump to Today"
                onClick={() => {
                  if (isToday) return;
                  haptics.tap();
                  setSelectedDate(today);
                }}
                className={`flex h-8 items-center gap-1 rounded-xl border border-white/10 bg-[#161820] px-2.5 text-[11px] font-medium text-zinc-200 active:scale-95 hover:text-white ${
                  isToday ? 'pointer-events-none opacity-0' : 'opacity-100'
                }`}
              >
                <RotateCcw className="h-3 w-3 text-[#5B8DEF]" />
                <span>Today</span>
              </button>
            )}
            {showCalendar && (
              <div className="flex items-center rounded-xl border border-white/[0.09] bg-[#161820] p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    setSelectedDate(addDays(selectedDate, -7));
                  }}
                  aria-label="Previous week"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 active:scale-95 hover:bg-white/[0.07] hover:text-white"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    setSelectedDate(addDays(selectedDate, 7));
                  }}
                  aria-label="Next week"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 active:scale-95 hover:bg-white/[0.07] hover:text-white"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}

            {activeTab === 'dashboard' && (
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onToggleEditGrid();
                }}
                aria-label="Edit dashboard"
                title="Edit Dashboard"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.12] bg-[#181B24] text-zinc-200 active:scale-95 hover:border-white/25 hover:bg-[#202430] hover:text-white"
              >
                <Pencil className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Fixed-height 7-day circular weekday strip (swipe left/right to change week) */}
        {showCalendar && (
          <div
            onPointerDown={(e) => {
              if (e.isPrimary) weekSwipeX.current = e.clientX;
            }}
            onPointerUp={(e) => {
              const startX = weekSwipeX.current;
              weekSwipeX.current = null;
              if (startX === null) return;
              const dx = e.clientX - startX;
              if (Math.abs(dx) >= 44) {
                haptics.tap();
                setSelectedDate(addDays(selectedDate, dx < 0 ? 7 : -7));
              }
            }}
            className="mt-1.5 grid h-[52px] grid-cols-7 items-center select-none"
          >
            {weekDays.map((d) => {
              const selected = d.key === selectedDate;
              const isCurrentDay = d.key === today;
              const hasLogs = loggedDateSet.has(d.key);

              return (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    setSelectedDate(d.key);
                  }}
                  className="flex flex-col items-center gap-1 py-0.5 transition duration-100 active:scale-95"
                >
                  <span
                    className={`text-[10px] font-medium ${
                      selected ? 'text-white' : isCurrentDay ? 'text-[#5B8DEF]' : 'text-zinc-500'
                    }`}
                  >
                    {d.letter}
                  </span>
                  <span
                    className={`tabular flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold transition duration-100 ${
                      selected
                        ? 'bg-white text-black'
                        : isCurrentDay
                          ? 'text-[#5B8DEF] ring-1 ring-[#5B8DEF]/50'
                          : 'text-zinc-300 hover:bg-white/[0.06]'
                    }`}
                  >
                    {d.dayNum}
                  </span>
                  <span
                    className={`h-1 w-1 rounded-full ${
                      hasLogs ? (selected ? 'bg-white' : 'bg-[#5B8DEF]') : 'bg-transparent'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </header>
  );
}
