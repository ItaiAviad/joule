import { useMemo, useState } from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { addDays, formatHour } from '@/core/dates';
import { sumLogEntries } from '@/core/nutrition';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { SwipeRow } from '@/components/ui/SwipeRow';
import type { FoodLogEntry } from '@/types/nutrition';

interface HourlyTimelineProps {
  onAddAtHour: (hour: number) => void;
}

const DEFAULT_VISIBLE_HOURS = [7, 8, 9, 10, 12, 13, 14, 16, 18, 19, 20, 21, 22];

export function HourlyTimeline({ onAddAtHour }: HourlyTimelineProps) {
  const { foodLogs, selectedDate, deleteFoodLog, copyFoodLogsToDate } = useAppStore();
  const [showAllHours, setShowAllHours] = useState(false);

  const dayLogs = useMemo(
    () =>
      foodLogs
        .filter((l) => l.date === selectedDate)
        .sort((a, b) => a.hour - b.hour || a.minute - b.minute),
    [foodLogs, selectedDate]
  );

  const yesterdayLogs = useMemo(() => {
    const prevDate = addDays(selectedDate, -1);
    return foodLogs.filter((l) => l.date === prevDate);
  }, [foodLogs, selectedDate]);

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
    const set = new Set<number>([...DEFAULT_VISIBLE_HOURS, ...byHour.keys()]);
    return Array.from(set).sort((a, b) => a - b);
  }, [showAllHours, byHour]);

  const totals = sumLogEntries(dayLogs);

  const handleCopyYesterday = async () => {
    if (yesterdayLogs.length === 0) return;
    haptics.success();
    await copyFoodLogsToDate(yesterdayLogs, selectedDate);
  };

  return (
    <div className="space-y-4">
      {/* Compact day summary strip */}
      <div className="surface-card flex items-center justify-between rounded-2xl px-4 py-3">
        <div>
          <div className="tabular text-lg font-semibold text-white">
            {totals.calories.toLocaleString()} <span className="text-xs font-normal text-zinc-500">kcal</span>
          </div>
          <div className="tabular text-[11px] text-zinc-400">
            P {totals.protein}g · C {totals.carbs}g · F {totals.fat}g · Fiber {totals.fiber}g
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {yesterdayLogs.length > 0 && (
            <button
              type="button"
              onClick={() => void handleCopyYesterday()}
              className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 transition active:scale-95"
            >
              <Copy className="h-3.5 w-3.5 text-emerald-400" />
              <span>Copy Yesterday</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAllHours((v) => !v)}
            className="rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-zinc-400"
          >
            {showAllHours ? 'Compact' : '24h'}
          </button>
        </div>
      </div>

      {/* Hourly timeline */}
      <div className="space-y-2">
        {hoursToRender.map((h) => {
          const entries = byHour.get(h) ?? [];
          const hourKcal = entries.reduce((acc, e) => acc + e.nutrients.calories, 0);

          return (
            <div key={h} className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span className="tabular text-xs font-medium text-zinc-500">{formatHour(h)}</span>
                  {hourKcal > 0 && (
                    <span className="tabular rounded-full bg-white/[0.05] px-2 py-0.5 text-[10px] text-zinc-300">
                      {hourKcal} kcal
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onAddAtHour(h);
                  }}
                  aria-label={`Add food at ${formatHour(h)}`}
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-white/[0.04] text-zinc-400 transition active:scale-90 hover:bg-emerald-500/20 hover:text-emerald-400"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              {entries.length > 0 && (
                <div className="space-y-1.5 pl-2">
                  {entries.map((entry) => (
                    <SwipeRow
                      key={entry.id}
                      onDelete={() => void deleteFoodLog(entry.id)}
                      onCopy={() => void copyFoodLogsToDate([entry], selectedDate, entry.hour)}
                    >
                      <div className="surface-card flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5">
                        <div className="min-w-0 flex-1">
                          <div dir="auto" className="truncate text-sm font-medium text-zinc-100">
                            {entry.foodName}
                          </div>
                          <div className="tabular mt-0.5 text-[11px] text-zinc-500">
                            {entry.servingLabel}
                            {entry.grams > 0 ? ` (${entry.grams}g)` : ''} · P{entry.nutrients.protein} C
                            {entry.nutrients.carbs} F{entry.nutrients.fat}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <span className="tabular text-sm font-semibold text-white">
                            {entry.nutrients.calories}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              haptics.delete();
                              void deleteFoodLog(entry.id);
                            }}
                            aria-label="Delete entry"
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-600 transition hover:bg-rose-500/15 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </SwipeRow>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
