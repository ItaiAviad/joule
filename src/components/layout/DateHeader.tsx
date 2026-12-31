import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Pencil, RotateCcw } from 'lucide-react';
import { addDays, fromDateKey, toDateKey } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { CalendarPanel } from '@/components/ui/CalendarPanel';
import { DEFAULT_DASHBOARD_LAYOUT, type NavTabId } from '@/types/dashboard';

interface DateHeaderProps {
  activeTab: NavTabId;
  editingGrid: boolean;
  onToggleEditGrid: () => void;
  onEditLogNutrients?: () => void;
}

const WEEKDAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const TAB_TITLES: Partial<Record<NavTabId, string>> = {
  body: 'Body',
  recipes: 'Recipes',
  settings: 'More',
};

function JouleMark() {
  return (
    <svg
      viewBox="112 96 288 320"
      aria-hidden="true"
      className="h-[19px] w-[19px] shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
    >
      <defs>
        <linearGradient id="joule-j-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#D4DCF0" />
        </linearGradient>
        <radialGradient id="joule-dot-grad" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FFB882" />
          <stop offset="55%" stopColor="#FF7A2F" />
          <stop offset="100%" stopColor="#DC5812" />
        </radialGradient>
      </defs>
      <path
        d="M 334 138 L 334 298 A 78 78 0 0 1 178 298"
        fill="none"
        stroke="url(#joule-j-grad)"
        strokeWidth="62"
        strokeLinecap="round"
      />
      <circle cx="178" cy="156" r="36" fill="url(#joule-dot-grad)" />
    </svg>
  );
}

export function DateHeader({
  activeTab,
  editingGrid,
  onToggleEditGrid,
  onEditLogNutrients,
}: DateHeaderProps) {
  const { selectedDate, setSelectedDate, foodLogs, profile, updateDashboardLayout } = useAppStore();
  const today = toDateKey();
  const isToday = selectedDate === today;
  const weekStartDay = profile.weekStartDay ?? 0;
  const weekSwipe = useRef<{ x: number; y: number; horizontal: boolean } | null>(null);
  const [weekDragX, setWeekDragX] = useState(0);
  const suppressDayClick = useRef(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const calendarPopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!calendarOpen) return;
    const onDown = (e: PointerEvent) => {
      if (calendarPopoverRef.current && !calendarPopoverRef.current.contains(e.target as Node)) {
        setCalendarOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCalendarOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [calendarOpen]);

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
      month: 'short',
      year: 'numeric',
    });
  }, [selectedDate]);

  const showCalendar =
    activeTab === 'dashboard' ||
    activeTab === 'log' ||
    activeTab === 'nutrients';

  const isEditingDashboard = activeTab === 'dashboard' && editingGrid;

  return (
    <header className="bg-transparent">
      <div ref={calendarPopoverRef} className="relative mx-auto max-w-2xl px-3.5 pt-2.5 pb-1">
        {/* Fixed-height top row (zero layout shift in normal or edit mode) */}
        <div className="flex h-9 items-center justify-between gap-2">
          {isEditingDashboard ? (
            <>
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center">
                  <Pencil className="h-4 w-4 text-[#9D7BFF]" />
                </span>
                <span className="truncate text-[0.95rem] leading-none font-semibold tracking-tight text-white">
                  Edit Dashboard
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    void updateDashboardLayout(DEFAULT_DASHBOARD_LAYOUT);
                  }}
                  className="flex h-9 items-center gap-1.5 rounded-xl bg-[#292F42] px-3 text-xs font-medium text-zinc-300 active:scale-95 hover:bg-[#242938] hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onToggleEditGrid();
                  }}
                  className="glass-accent-violet flex h-9 items-center gap-1 rounded-xl px-3.5 text-xs font-semibold text-white active:scale-95"
                >
                  <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                  <span>Done</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center">
                  <JouleMark />
                </span>
                {showCalendar ? (
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      setCalendarOpen((v) => !v);
                    }}
                    aria-expanded={calendarOpen}
                    aria-label="Jump to date"
                    className={`truncate rounded-xl px-2 py-1.5 -ml-1.5 text-[0.95rem] leading-none font-semibold tracking-tight text-white transition-colors active:scale-[0.98] ${
                      calendarOpen ? 'bg-white/[0.1]' : 'hover:bg-white/[0.06]'
                    }`}
                  >
                    {monthLabel}
                  </button>
                ) : (
                  <span className="text-[0.95rem] leading-none font-semibold tracking-tight text-white">
                    {TAB_TITLES[activeTab] ?? ''}
                  </span>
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
                    className="glass-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-300 active:scale-95 hover:text-white"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                )}

                {activeTab === 'log' && onEditLogNutrients && (
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      onEditLogNutrients();
                    }}
                    aria-label="Edit log bar nutrients"
                    title="Log Bar Nutrients"
                    className="glass-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-300 active:scale-95 hover:text-white"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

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
                    className={`glass-btn flex h-9 w-9 items-center justify-center rounded-xl text-[#9D7BFF] active:scale-95 hover:text-white ${
                      isToday ? 'pointer-events-none opacity-0' : 'opacity-100'
                    }`}
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                )}
                {showCalendar && (
                  <div className="glass-btn flex h-9 items-center rounded-xl p-0.5">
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
              </div>
            </>
          )}
        </div>

        {/* Smoothly collapsible 7-day circular weekday strip (stays in place while editing for zero jump) */}
        <div
          aria-hidden={!showCalendar}
          style={{ willChange: 'grid-template-rows, opacity' }}
          className={`grid transform-gpu transition-[grid-template-rows,opacity] duration-120 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            showCalendar
              ? 'grid-rows-[1fr] opacity-100'
              : 'pointer-events-none grid-rows-[0fr] opacity-0'
          }`}
        >
          <div className="overflow-hidden">
            <div
              style={{ touchAction: 'pan-y' }}
              onPointerDown={(e) => {
                if (isEditingDashboard || !e.isPrimary) return;
                e.stopPropagation();
                suppressDayClick.current = false;
                weekSwipe.current = { x: e.clientX, y: e.clientY, horizontal: false };
              }}
              onPointerMove={(e) => {
                const s = weekSwipe.current;
                if (isEditingDashboard || !s || !e.isPrimary) return;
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
                setWeekDragX(Math.max(-56, Math.min(56, dx * 0.45)));
              }}
              onPointerUp={(e) => {
                const s = weekSwipe.current;
                weekSwipe.current = null;
                setWeekDragX(0);
                if (isEditingDashboard || !s || !e.isPrimary) return;
                const dx = e.clientX - s.x;
                const dy = e.clientY - s.y;
                if (Math.abs(dx) >= 34 && Math.abs(dx) > Math.abs(dy) * 1.2) {
                  suppressDayClick.current = true;
                  haptics.tap();
                  setSelectedDate(addDays(selectedDate, dx < 0 ? 7 : -7));
                }
              }}
              onPointerCancel={() => {
                weekSwipe.current = null;
                setWeekDragX(0);
              }}
              className={`mt-1.5 overflow-x-clip pb-1 select-none transition-opacity duration-100 ${
                isEditingDashboard ? 'pointer-events-none opacity-25' : 'opacity-100'
              }`}
            >
              <div
                style={{
                  transform: weekDragX ? `translate3d(${weekDragX}px, 0, 0)` : undefined,
                  transition:
                    weekDragX === 0 ? 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1)' : undefined,
                }}
                className="grid grid-cols-7 items-center"
              >
                {weekDays.map((d) => {
                  const selected = d.key === selectedDate;
                  const isCurrentDay = d.key === today;
                  const hasLogs = loggedDateSet.has(d.key);

                  return (
                    <button
                      key={d.key}
                      type="button"
                      tabIndex={showCalendar ? 0 : -1}
                      onClick={() => {
                        if (suppressDayClick.current) {
                          suppressDayClick.current = false;
                          return;
                        }
                        haptics.tap();
                        setSelectedDate(d.key);
                      }}
                      className="flex flex-col items-center gap-1 py-1 transition duration-100 active:scale-95"
                    >
                      <span
                        className={`text-[0.7rem] leading-none font-medium ${
                          selected ? 'text-white' : isCurrentDay ? 'text-[#9D7BFF]' : 'text-zinc-500'
                        }`}
                      >
                        {d.letter}
                      </span>
                      <span
                        className={`tabular flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold ${
                          selected
                            ? 'glass-accent-violet text-white'
                            : isCurrentDay
                              ? 'glass-tile-violet text-[#C4B5FD]'
                              : 'text-zinc-300 hover:bg-white/[0.07]'
                        }`}
                      >
                        {d.dayNum}
                      </span>
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          hasLogs ? (selected ? 'bg-white' : 'bg-[#FF8A3D]') : 'bg-transparent'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Floating full calendar popover when tapping month/year */}
        {showCalendar && calendarOpen && (
          <div className="absolute top-13 left-3.5 z-40 w-[300px] max-w-[calc(100%-1.75rem)] rounded-2xl bg-[#23283A]/88 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_20px_48px_rgba(0,0,0,0.75)] backdrop-blur-2xl backdrop-saturate-150">
            <CalendarPanel
              value={selectedDate}
              markedDates={loggedDateSet}
              onSelect={(key) => {
                setSelectedDate(key);
                setCalendarOpen(false);
              }}
            />
          </div>
        )}
      </div>
    </header>
  );
}
