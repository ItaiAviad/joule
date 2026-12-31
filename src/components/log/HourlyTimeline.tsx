import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Clock, Copy, Plus, Trash2 } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { currentTimeSlot, formatHour, formatTime, toDateKey } from '@/core/dates';
import { sumLogEntries } from '@/core/nutrition';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { SwipeRow } from '@/components/ui/SwipeRow';
import { CopyDaySheet } from './CopyDaySheet';
import { EditLogEntrySheet } from './EditLogEntrySheet';
import type { TrackableNutrientKey } from '@/core/nutrientsCatalog';
import type { FoodLogEntry } from '@/types/nutrition';

interface HourlyTimelineProps {
  onAddAtHour: (hour: number) => void;
  onOpenNutrients: (focusKey?: TrackableNutrientKey) => void;
}

const EXTRA_NUTRIENT_META = {
  fiber: { label: 'Fiber', unit: 'g' },
  sugar: { label: 'Sugar', unit: 'g' },
  sodium: { label: 'Sodium', unit: 'mg' },
  caffeine: { label: 'Caffeine', unit: 'mg' },
  saturatedFat: { label: 'Sat Fat', unit: 'g' },
} as const;

export function HourlyTimeline({ onAddAtHour, onOpenNutrients }: HourlyTimelineProps) {
  const {
    foodLogs,
    selectedDate,
    targets,
    profile,
    updateProfile,
    addFoodLog,
    deleteFoodLog,
    copyFoodLogsToDate,
  } = useAppStore();
  const [showAllHours, setShowAllHours] = useState(false);
  const [editingEntry, setEditingEntry] = useState<FoodLogEntry | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);

  // Long-press drag-to-move item between hours
  const [movingEntry, setMovingEntry] = useState<FoodLogEntry | null>(null);
  const [hoverHour, setHoverHour] = useState<number | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const holdStartRef = useRef<{ x: number; y: number } | null>(null);
  const justMovedRef = useRef(false);

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    holdStartRef.current = null;
  };

  const findHourAtPoint = (clientX: number, clientY: number): number | null => {
    const els = document.elementsFromPoint(clientX, clientY);
    for (const el of els) {
      const slot = (el as HTMLElement).closest?.('[data-hour-slot]') as HTMLElement | null;
      if (slot?.dataset.hourSlot !== undefined) {
        return Number(slot.dataset.hourSlot);
      }
    }
    return null;
  };

  useEffect(() => {
    if (!movingEntry) return;

    const onMove = (e: PointerEvent) => {
      e.preventDefault();
      setDragPos({ x: e.clientX, y: e.clientY });
      const target = findHourAtPoint(e.clientX, e.clientY);
      setHoverHour((prev) => {
        if (target !== null && target !== prev) haptics.tap();
        return target;
      });
    };

    const onUp = () => {
      if (hoverHour !== null && hoverHour !== movingEntry.hour) {
        haptics.success();
        void addFoodLog({ ...movingEntry, hour: hoverHour });
      }
      setMovingEntry(null);
      setHoverHour(null);
      setDragPos(null);
      justMovedRef.current = true;
      window.setTimeout(() => {
        justMovedRef.current = false;
      }, 120);
    };

    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [movingEntry, hoverHour, addFoodLog]);

  const startHold = (entry: FoodLogEntry, e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    clearHoldTimer();
    holdStartRef.current = { x: e.clientX, y: e.clientY };
    const startX = e.clientX;
    const startY = e.clientY;
    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      haptics.tap();
      setMovingEntry(entry);
      setHoverHour(entry.hour);
      setDragPos({ x: startX, y: startY });
    }, 380);
  };

  const trackHoldMove = (e: React.PointerEvent) => {
    if (!holdStartRef.current) return;
    const dx = Math.abs(e.clientX - holdStartRef.current.x);
    const dy = Math.abs(e.clientY - holdStartRef.current.y);
    if (dx > 8 || dy > 8) {
      clearHoldTimer();
    }
  };

  const dayLogs = useMemo(
    () =>
      foodLogs
        .filter((l) => l.date === selectedDate)
        .sort((a, b) => a.hour - b.hour || a.minute - b.minute),
    [foodLogs, selectedDate]
  );

  const byHour = useMemo(() => {
    const map = new Map<number, FoodLogEntry[]>();
    for (const entry of dayLogs) {
      const list = map.get(entry.hour) ?? [];
      list.push(entry);
      map.set(entry.hour, list);
    }
    return map;
  }, [dayLogs]);

  const hoursToRender = useMemo(() => {
    if (showAllHours) return Array.from({ length: 24 }, (_, i) => i);
    const loggedHours = Array.from(byHour.keys()).sort((a, b) => a - b);
    if (loggedHours.length > 0) return loggedHours;
    // Empty day: show a single clean slot at current hour (today) or 12:00 (other days)
    return [selectedDate === toDateKey() ? currentTimeSlot().hour : 12];
  }, [showAllHours, byHour, selectedDate]);

  const totals = sumLogEntries(dayLogs);
  const remaining = targets.calories - totals.calories;
  const accents = APP_CONFIG.theme.accents;
  const pinnedExtras = profile.pinnedLogNutrients ?? [];

  return (
    <div className="space-y-4">
      {/* MacroFactor-style Macro Ribbon: crisp white numbers, tinted squircle tiles + inset progress bars */}
      <div className="grid grid-cols-4 gap-2">
        {[
          {
            key: 'calories' as const,
            title: 'Calories',
            short: 'Kcal',
            target: targets.calories,
            sub: remaining >= 0 ? `${remaining} left` : `${Math.abs(remaining)} over`,
            value: `${totals.calories}`,
            unit: 'kcal',
            pct: Math.min(100, Math.round((totals.calories / Math.max(1, targets.calories)) * 100)),
            color: accents.calories,
            bg: 'rgba(255, 122, 47, 0.14)',
          },
          {
            key: 'protein' as const,
            title: 'Protein',
            short: 'Protein',
            target: targets.protein,
            sub: `/ ${targets.protein}g`,
            value: `${Math.round(totals.protein)}`,
            unit: 'g',
            pct: Math.min(100, Math.round((totals.protein / Math.max(1, targets.protein)) * 100)),
            color: accents.protein,
            bg: 'rgba(56, 189, 248, 0.14)',
          },
          {
            key: 'carbs' as const,
            title: 'Carbs',
            short: 'Carbs',
            target: targets.carbs,
            sub: `/ ${targets.carbs}g`,
            value: `${Math.round(totals.carbs)}`,
            unit: 'g',
            pct: Math.min(100, Math.round((totals.carbs / Math.max(1, targets.carbs)) * 100)),
            color: accents.carbs,
            bg: 'rgba(16, 229, 165, 0.14)',
          },
          {
            key: 'fat' as const,
            title: 'Fat',
            short: 'Fat',
            target: targets.fat,
            sub: `/ ${targets.fat}g`,
            value: `${Math.round(totals.fat)}`,
            unit: 'g',
            pct: Math.min(100, Math.round((totals.fat / Math.max(1, targets.fat)) * 100)),
            color: accents.fat,
            bg: 'rgba(255, 184, 46, 0.14)',
          },
        ].map((tile) => (
          <button
            key={tile.key}
            type="button"
            onClick={() => {
              haptics.tap();
              onOpenNutrients();
            }}
            style={{ backgroundColor: tile.bg }}
            className="flex flex-col justify-between rounded-xl px-2.5 pt-2.5 pb-2.5 text-left shadow-md shadow-black/25 active:scale-95"
          >
            <div className="truncate text-[10px] font-semibold tracking-wide text-zinc-400">
              {tile.short}
            </div>
            <div className="tabular mt-1 truncate text-[15px] leading-none font-semibold text-white">
              {tile.value}
              <span className="ml-0.5 text-[10px] font-normal text-zinc-400">{tile.unit}</span>
            </div>
            <div className="tabular mt-1 truncate text-[10px] font-medium text-zinc-400">
              {tile.sub}
            </div>
            <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-black/30">
              <div
                className="h-full rounded-full"
                style={{ width: `${tile.pct}%`, backgroundColor: tile.color }}
              />
            </div>
          </button>
        ))}
      </div>

      {/* Optional user-pinned extra nutrients */}
      {pinnedExtras.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {pinnedExtras.map((key) => {
            const meta = EXTRA_NUTRIENT_META[key];
            const val = totals[key] ?? 0;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  haptics.tap();
                  onOpenNutrients(key);
                }}
                className="tabular flex items-baseline gap-1.5 rounded-xl bg-[#1C202C] px-3 py-2 text-xs text-zinc-300 shadow-sm shadow-black/20 active:scale-95 hover:bg-[#232838]"
              >
                <span className="text-[11px] text-zinc-400">{meta.label}</span>
                <span className="font-semibold text-white">
                  {val}
                  <span className="ml-0.5 text-[10px] font-normal text-zinc-400">{meta.unit}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Consistent section header + actions */}
      <div className="space-y-2">
        <div className="flex h-7 items-center justify-between px-1">
          <span className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
            Timeline
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                setCopyOpen(true);
              }}
              aria-label="Copy from another day"
              title="Copy from another day"
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1C202C] text-zinc-400 shadow-sm shadow-black/25 active:scale-95 hover:bg-[#232838] hover:text-zinc-200"
            >
              <Copy className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                void updateProfile({ showExactLogTime: !profile.showExactLogTime });
              }}
              aria-label="Toggle exact timestamps"
              title={profile.showExactLogTime ? 'Hide exact times' : 'Show exact times'}
              className={`flex h-7 w-7 items-center justify-center rounded-lg shadow-sm shadow-black/25 active:scale-95 ${
                profile.showExactLogTime
                  ? 'bg-[#7C6CF6] text-white'
                  : 'bg-[#1C202C] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Clock className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                setShowAllHours((v) => !v);
              }}
              className={`h-7 rounded-lg px-2 text-[11px] font-medium shadow-sm shadow-black/25 active:scale-95 ${
                showAllHours
                  ? 'bg-[#7C6CF6] text-white'
                  : 'bg-[#1C202C] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              24h
            </button>
          </div>
        </div>

        {/* Unified Hourly Rail */}
        <div className="surface-card divide-y divide-white/[0.06] rounded-2xl">
          {hoursToRender.map((h) => {
            const entries = byHour.get(h) ?? [];
            const isDropTarget = movingEntry !== null && hoverHour === h;

            return (
              <div
                key={h}
                data-hour-slot={h}
                className={`px-4 py-2.5 transition-colors duration-100 ${
                  isDropTarget ? 'bg-[#7C6CF6]/18' : ''
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`tabular text-xs font-semibold ${
                      isDropTarget
                        ? 'text-[#A78BFA]'
                        : entries.length > 0
                          ? 'text-zinc-200'
                          : 'text-zinc-600'
                    }`}
                  >
                    {formatHour(h)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      onAddAtHour(h);
                    }}
                    aria-label={`Add food at ${formatHour(h)}`}
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-400 active:scale-90 hover:bg-white/[0.08] hover:text-white"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                {entries.length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    {entries.map((entry) => {
                      const isBeingMoved = movingEntry?.id === entry.id;
                      const portionText =
                        entry.grams > 0 && !entry.servingLabel.includes(`${entry.grams}g`)
                          ? `${entry.servingLabel} · ${entry.grams}g`
                          : entry.servingLabel;
                      return (
                        <SwipeRow
                          key={entry.id}
                          disabled={movingEntry !== null}
                          onDelete={() => void deleteFoodLog(entry.id)}
                          onCopy={() => void copyFoodLogsToDate([entry], selectedDate, entry.hour)}
                        >
                          <div
                            onPointerDown={(e) => startHold(entry, e)}
                            onPointerMove={trackHoldMove}
                            onPointerUp={clearHoldTimer}
                            onPointerCancel={clearHoldTimer}
                            className={`surface-elevated flex select-none items-center justify-between gap-2 rounded-xl px-3 py-2.5 transition-opacity duration-100 ${
                              isBeingMoved ? 'opacity-35' : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (justMovedRef.current) return;
                                haptics.tap();
                                setEditingEntry(entry);
                              }}
                              className="min-w-0 flex-1 text-left"
                            >
                              <div className="flex items-baseline justify-between gap-2">
                                <div dir="auto" className="truncate text-[13px] font-medium text-white">
                                  {entry.foodName}
                                </div>
                                <div className="tabular flex shrink-0 items-center gap-1.5 text-[11px] text-zinc-400">
                                  {profile.showExactLogTime && (
                                    <span className="text-zinc-500">
                                      {formatTime(entry.hour, entry.minute)}
                                    </span>
                                  )}
                                  <span>{portionText}</span>
                                </div>
                              </div>

                              <div className="tabular mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                                <span
                                  style={{
                                    backgroundColor: `${accents.calories}1c`,
                                    color: accents.calories,
                                  }}
                                  className="rounded-md px-1.5 py-0.5"
                                >
                                  {entry.nutrients.calories}
                                  <span className="ml-0.5 text-[9.5px] font-medium opacity-75">
                                    kcal
                                  </span>
                                </span>
                                <span
                                  style={{
                                    backgroundColor: `${accents.protein}18`,
                                    color: accents.protein,
                                  }}
                                  className="rounded-md px-1.5 py-0.5"
                                >
                                  <span className="opacity-70">P </span>
                                  {entry.nutrients.protein}
                                </span>
                                <span
                                  style={{
                                    backgroundColor: `${accents.carbs}18`,
                                    color: accents.carbs,
                                  }}
                                  className="rounded-md px-1.5 py-0.5"
                                >
                                  <span className="opacity-70">C </span>
                                  {entry.nutrients.carbs}
                                </span>
                                <span
                                  style={{
                                    backgroundColor: `${accents.fat}18`,
                                    color: accents.fat,
                                  }}
                                  className="rounded-md px-1.5 py-0.5"
                                >
                                  <span className="opacity-70">F </span>
                                  {entry.nutrients.fat}
                                </span>
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                haptics.delete();
                                void deleteFoodLog(entry.id);
                              }}
                              aria-label="Delete entry"
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-500 hover:bg-rose-500/15 hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </SwipeRow>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Floating drag ghost while moving an item to another hour (portaled to body for exact viewport coords) */}
      {movingEntry &&
        dragPos &&
        createPortal(
          <div
            style={{
              left: dragPos.x,
              top: dragPos.y,
              transform: 'translate(-50%, -65%)',
            }}
            className="pointer-events-none fixed z-[9999] flex max-w-[260px] items-center gap-2 rounded-2xl bg-[#272B3C] px-3.5 py-2.5 shadow-[0_16px_40px_rgba(0,0,0,0.75)] ring-1 ring-[#7C6CF6]/60"
          >
            <span dir="auto" className="truncate text-xs font-semibold text-white">
              {movingEntry.foodName}
            </span>
            {hoverHour !== null && (
              <span className="tabular shrink-0 rounded-lg bg-[#7C6CF6] px-2 py-0.5 text-[10px] font-semibold text-white">
                {formatHour(hoverHour)}
              </span>
            )}
          </div>,
          document.body
        )}

      <EditLogEntrySheet
        entry={editingEntry}
        onClose={() => setEditingEntry(null)}
      />
      <CopyDaySheet
        open={copyOpen}
        targetDate={selectedDate}
        onClose={() => setCopyOpen(false)}
      />
    </div>
  );
}
