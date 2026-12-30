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
  const weekSwipe = useRef<{ x: number; y: number; dragged: boolean } | null>(null);
  const suppressDayClick = useRef(false);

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
      <header className="bg-[#121318]">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 pt-3 pb-2">
          <div className="flex items-center gap-2">
            <Pencil className="h-4 w-4 text-[#9D7BFF]" />
            <span className="text-sm font-semibold text-white">Edit Dashboard</span>
          </div>
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onToggleEditGrid();
            }}
            className="flex items-center gap-1 rounded-full bg-[#7C6CF6] px-3.5 py-1.5 text-xs font-semibold text-white active:scale-95"
          >
            <Check className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>Done</span>
          </button>
        </div>
      </header>
    );
  }

  return (
    <header className="bg-[#121318]">
      <div className="mx-auto max-w-2xl px-3.5 pt-2.5 pb-1">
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
                aria-label="Jump to today"
                title="Jump to today"
                onClick={() => {
                  if (isToday) return;
                  haptics.tap();
                  setSelectedDate(today);
                }}
                className={`flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#1C1E26] text-[#9D7BFF] active:scale-95 hover:border-[#9D7BFF]/40 hover:text-white ${
                  isToday ? 'pointer-events-none opacity-0' : 'opacity-100'
                }`}
              >
                <RotateCcw className="h-4 w-4" />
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
            style={{ touchAction: 'pan-y' }}
            onPointerDown={(e) => {
              if (!e.isPrimary) return;
              suppressDayClick.current = false;
              weekSwipe.current = { x: e.clientX, y: e.clientY, dragged: false };
            }}
            onPointerMove={(e) => {
              if (!weekSwipe.current || !e.isPrimary) return;
              const dx = e.clientX - weekSwipe.current.x;
              const dy = e.clientY - weekSwipe.current.y;
              if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy)) {
                weekSwipe.current.dragged = true;
              }
            }}
            onPointerUp={(e) => {
              const s = weekSwipe.current;
              weekSwipe.current = null;
              if (!s || !e.isPrimary) return;
              const dx = e.clientX - s.x;
              const dy = e.clientY - s.y;
              if (Math.abs(dx) >= 34 && Math.abs(dx) > Math.abs(dy)) {
                suppressDayClick.current = true;
                haptics.tap();
                setSelectedDate(addDays(selectedDate, dx < 0 ? 7 : -7));
              }
            }}
            onPointerCancel={() => {
              weekSwipe.current = null;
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
                    if (suppressDayClick.current) {
                      suppressDayClick.current = false;
                      return;
                    }
                    haptics.tap();
                    setSelectedDate(d.key);
                  }}
                  className="flex flex-col items-center gap-1 py-0.5 transition duration-100 active:scale-95"
                >
                  <span
                    className={`text-[10px] font-medium ${
                      selected ? 'text-white' : isCurrentDay ? 'text-[#9D7BFF]' : 'text-zinc-500'
                    }`}
                  >
                    {d.letter}
                  </span>
                  <span
                    className={`tabular flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
                      selected
                        ? 'bg-[#7C6CF6] text-white shadow-sm shadow-[#7C6CF6]/30'
                        : isCurrentDay
                          ? 'text-[#9D7BFF] ring-1 ring-[#9D7BFF]/60'
                          : 'text-zinc-300 hover:bg-white/[0.07]'
                    }`}
                  >
                    {d.dayNum}
                  </span>
                  <span
                    className={`h-1 w-1 rounded-full ${
                      hasLogs ? (selected ? 'bg-white' : 'bg-[#FF8A3D]') : 'bg-transparent'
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
