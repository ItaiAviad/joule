import { useMemo } from 'react';
import { Check, ChevronLeft, ChevronRight, Pencil, Zap } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { addDays, fromDateKey, toDateKey } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import type { NavTabId } from '@/types/dashboard';

interface DateHeaderProps {
  activeTab: NavTabId;
  editingGrid: boolean;
  onToggleEditGrid: () => void;
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function DateHeader({ activeTab, editingGrid, onToggleEditGrid }: DateHeaderProps) {
  const { selectedDate, setSelectedDate, foodLogs } = useAppStore();
  const today = toDateKey();
  const isToday = selectedDate === today;

  // Build Sun..Sat week containing selectedDate
  const weekDays = useMemo(() => {
    const sel = fromDateKey(selectedDate);
    const startOfWeek = addDays(selectedDate, -sel.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const key = addDays(startOfWeek, i);
      const d = fromDateKey(key);
      return {
        key,
        weekday: WEEKDAY_SHORT[d.getDay()] ?? '',
        dayNum: d.getDate(),
      };
    });
  }, [selectedDate]);

  const loggedDateSet = useMemo(
    () => new Set(foodLogs.map((l) => l.date)),
    [foodLogs]
  );

  const monthLabel = useMemo(() => {
    return fromDateKey(selectedDate).toLocaleDateString('en-US', {
      month: 'short',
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
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-black/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <Pencil className="h-4 w-4 text-[#5B8DEF]" />
            <span className="text-sm font-semibold text-white">Edit Home Grid</span>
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
    <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-black/95 backdrop-blur-md">
      <div className="mx-auto max-w-2xl px-3.5 pt-2.5 pb-2">
        {/* Top bar: Brand + Month/Week controls + Edit pencil */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/[0.09] text-white">
              <Zap className="h-3.5 w-3.5 fill-white" />
            </div>
            <span className="text-sm font-semibold tracking-tight text-white">
              {APP_CONFIG.name}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {showCalendar && (
              <div className="flex items-center gap-1">
                {!isToday && (
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      setSelectedDate(today);
                    }}
                    className="rounded-full bg-white/[0.08] px-2.5 py-1 text-[10px] font-semibold text-zinc-200 transition duration-100 active:scale-95 hover:bg-white/15"
                  >
                    Today
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    setSelectedDate(addDays(selectedDate, -7));
                  }}
                  aria-label="Previous week"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 transition duration-100 active:scale-90 hover:text-white"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="tabular min-w-[68px] text-center text-xs font-medium text-zinc-300">
                  {monthLabel}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    setSelectedDate(addDays(selectedDate, 7));
                  }}
                  aria-label="Next week"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 transition duration-100 active:scale-90 hover:text-white"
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
                aria-label="Edit home grid"
                title="Edit Home Grid"
                className="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-[#161820] text-zinc-300 transition duration-100 active:scale-90 hover:border-white/20 hover:text-white"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* MacroFactor-style 7-Day Weekday Strip */}
        {showCalendar && (
          <div className="mt-2 grid grid-cols-7 gap-1">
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
                  className={`flex flex-col items-center rounded-xl py-1.5 transition duration-100 active:scale-95 ${
                    selected
                      ? 'bg-white text-black'
                      : isCurrentDay
                        ? 'border border-white/15 bg-white/[0.05] text-white'
                        : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
                  }`}
                >
                  <span
                    className={`text-[10px] font-medium ${
                      selected ? 'text-black/65' : 'text-zinc-500'
                    }`}
                  >
                    {d.weekday}
                  </span>
                  <span className="tabular mt-0.5 text-xs font-semibold">{d.dayNum}</span>
                  <span
                    className={`mt-1 h-1 w-1 rounded-full ${
                      hasLogs
                        ? selected
                          ? 'bg-black'
                          : 'bg-[#5B8DEF]'
                        : 'bg-transparent'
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
