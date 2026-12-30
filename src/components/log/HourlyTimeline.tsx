import { useMemo, useState } from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { addDays, formatHour } from '@/core/dates';
import { sumLogEntries } from '@/core/nutrition';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { SwipeRow } from '@/components/ui/SwipeRow';
import type { FoodLogEntry } from '@/types/nutrition';

interface HourlyTimelineProps {
  onAddAtHour: (hour: number) => void;
}

const DEFAULT_VISIBLE_HOURS = [7, 9, 12, 14, 16, 19, 21];

export function HourlyTimeline({ onAddAtHour }: HourlyTimelineProps) {
  const { foodLogs, selectedDate, targets, deleteFoodLog, copyFoodLogsToDate } = useAppStore();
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
  const remaining = targets.calories - totals.calories;
  const accents = APP_CONFIG.theme.accents;

  const handleCopyYesterday = async () => {
    if (yesterdayLogs.length === 0) return;
    haptics.success();
    await copyFoodLogsToDate(yesterdayLogs, selectedDate);
  };

  return (
    <div className="space-y-3.5">
      {/* MacroFactor-style live Macro Ribbon */}
      <div className="surface-card rounded-2xl p-3">
        <div className="grid grid-cols-4 divide-x divide-white/[0.06] text-center">
          <div className="px-1">
            <div className="tabular text-sm font-semibold text-white">
              {totals.calories}
            </div>
            <div className="text-[10px] text-zinc-500">
              {remaining >= 0 ? `${remaining} left` : `${Math.abs(remaining)} over`}
            </div>
          </div>
          <div className="px-1">
            <div className="tabular text-sm font-semibold" style={{ color: accents.protein }}>
              {Math.round(totals.protein)}g
            </div>
            <div className="tabular text-[10px] text-zinc-500">/{targets.protein} P</div>
          </div>
          <div className="px-1">
            <div className="tabular text-sm font-semibold" style={{ color: accents.carbs }}>
              {Math.round(totals.carbs)}g
            </div>
            <div className="tabular text-[10px] text-zinc-500">/{targets.carbs} C</div>
          </div>
          <div className="px-1">
            <div className="tabular text-sm font-semibold" style={{ color: accents.fat }}>
              {Math.round(totals.fat)}g
            </div>
            <div className="tabular text-[10px] text-zinc-500">/{targets.fat} F</div>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between border-t border-white/[0.06] pt-2">
          <span className="tabular text-[11px] text-zinc-500">
            Fiber {totals.fiber}g / {targets.fiber}g
          </span>
          <div className="flex items-center gap-1.5">
            {yesterdayLogs.length > 0 && (
              <button
                type="button"
                onClick={() => void handleCopyYesterday()}
                className="flex items-center gap-1 rounded-lg bg-white/[0.06] px-2 py-1 text-[10px] font-medium text-zinc-200 transition active:scale-95"
              >
                <Copy className="h-3 w-3 text-[#5B8DEF]" />
                <span>Copy Yesterday</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAllHours((v) => !v)}
              className="rounded-lg bg-white/[0.05] px-2 py-1 text-[10px] font-medium text-zinc-400 hover:text-zinc-200"
            >
              {showAllHours ? 'Key Hours' : 'All 24h'}
            </button>
          </div>
        </div>
      </div>

      {/* Crisp vertical hourly rail */}
      <div className="divide-y divide-white/[0.05] rounded-2xl border border-white/[0.07] bg-[#111216]">
        {hoursToRender.map((h) => {
          const entries = byHour.get(h) ?? [];
          const hourKcal = entries.reduce((acc, e) => acc + e.nutrients.calories, 0);

          return (
            <div key={h} className="px-3.5 py-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className={`tabular text-xs font-medium ${
                      entries.length > 0 ? 'text-zinc-200' : 'text-zinc-600'
                    }`}
                  >
                    {formatHour(h)}
                  </span>
                  {hourKcal > 0 && (
                    <span className="tabular text-[11px] font-medium text-zinc-500">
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
                  className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-500 transition duration-100 active:scale-90 hover:bg-white/[0.08] hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              {entries.length > 0 && (
                <div className="mt-2 space-y-1.5">
                  {entries.map((entry) => (
                    <SwipeRow
                      key={entry.id}
                      onDelete={() => void deleteFoodLog(entry.id)}
                      onCopy={() => void copyFoodLogsToDate([entry], selectedDate, entry.hour)}
                    >
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#17191F] px-3 py-2">
                        <div className="min-w-0 flex-1">
                          <div dir="auto" className="truncate text-[13px] font-medium text-zinc-100">
                            {entry.foodName}
                          </div>
                          <div className="tabular mt-0.5 text-[11px] text-zinc-500">
                            {entry.servingLabel}
                            {entry.grams > 0 ? ` · ${entry.grams}g` : ''} · P{entry.nutrients.protein} C
                            {entry.nutrients.carbs} F{entry.nutrients.fat}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="tabular text-[13px] font-semibold text-white">
                            {entry.nutrients.calories}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              haptics.delete();
                              void deleteFoodLog(entry.id);
                            }}
                            aria-label="Delete entry"
                            className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-600 transition hover:bg-rose-500/15 hover:text-rose-400"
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
