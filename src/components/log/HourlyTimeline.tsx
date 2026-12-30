import { useMemo, useState } from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { addDays, formatHour } from '@/core/dates';
import { sumLogEntries } from '@/core/nutrition';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { SwipeRow } from '@/components/ui/SwipeRow';
import { EditLogEntrySheet } from './EditLogEntrySheet';
import type { FoodLogEntry } from '@/types/nutrition';

interface HourlyTimelineProps {
  onAddAtHour: (hour: number) => void;
}

const DEFAULT_VISIBLE_HOURS = [7, 9, 12, 14, 16, 19, 21];

const EXTRA_NUTRIENT_META = {
  fiber: { label: 'Fiber', unit: 'g' },
  sugar: { label: 'Sugar', unit: 'g' },
  sodium: { label: 'Sodium', unit: 'mg' },
  caffeine: { label: 'Caffeine', unit: 'mg' },
  saturatedFat: { label: 'Sat Fat', unit: 'g' },
} as const;

export function HourlyTimeline({ onAddAtHour }: HourlyTimelineProps) {
  const { foodLogs, selectedDate, targets, profile, deleteFoodLog, copyFoodLogsToDate } =
    useAppStore();
  const [showAllHours, setShowAllHours] = useState(false);
  const [editingEntry, setEditingEntry] = useState<FoodLogEntry | null>(null);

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
  const pinnedExtras = profile.pinnedLogNutrients ?? [];

  const handleCopyYesterday = async () => {
    if (yesterdayLogs.length === 0) return;
    haptics.success();
    await copyFoodLogsToDate(yesterdayLogs, selectedDate);
  };

  return (
    <div className="space-y-4">
      {/* Unified Macro Ribbon (Calories + P / C / F only by default) */}
      <div className="surface-card rounded-2xl p-3.5">
        <div className="grid grid-cols-4 divide-x divide-white/[0.06] text-center">
          <div className="px-1">
            <div className="tabular text-sm font-semibold text-white">{totals.calories}</div>
            <div className="tabular text-[10px] text-zinc-500">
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

        {/* Optional user-pinned extra nutrients */}
        {pinnedExtras.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-2 border-t border-white/[0.06] pt-2.5">
            {pinnedExtras.map((key) => {
              const meta = EXTRA_NUTRIENT_META[key];
              const val = totals[key] ?? 0;
              return (
                <div
                  key={key}
                  className="tabular rounded-lg bg-white/[0.04] px-2 py-1 text-[11px] text-zinc-300"
                >
                  <span className="text-zinc-500">{meta.label} </span>
                  <span className="font-semibold text-white">
                    {val}
                    {meta.unit}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Consistent section header + actions */}
      <div className="space-y-2">
        <div className="flex h-8 items-center justify-between px-1">
          <span className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
            Timeline
          </span>
          <div className="flex items-center gap-1.5">
            {yesterdayLogs.length > 0 && (
              <button
                type="button"
                onClick={() => void handleCopyYesterday()}
                className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#161820] px-2.5 py-1 text-[11px] font-medium text-zinc-200 active:scale-95"
              >
                <Copy className="h-3 w-3 text-[#5B8DEF]" />
                <span>Copy Yesterday</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAllHours((v) => !v)}
              className="rounded-xl border border-white/10 bg-[#161820] px-2.5 py-1 text-[11px] font-medium text-zinc-300 active:scale-95"
            >
              {showAllHours ? 'Key Hours' : '24h'}
            </button>
          </div>
        </div>

        {/* Unified Hourly Rail */}
        <div className="surface-card divide-y divide-white/[0.06] rounded-2xl">
          {hoursToRender.map((h) => {
            const entries = byHour.get(h) ?? [];
            const hourKcal = entries.reduce((acc, e) => acc + e.nutrients.calories, 0);

            return (
              <div key={h} className="px-4 py-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className={`tabular text-xs font-semibold ${
                        entries.length > 0 ? 'text-zinc-200' : 'text-zinc-600'
                      }`}
                    >
                      {formatHour(h)}
                    </span>
                    {hourKcal > 0 && (
                      <span className="tabular text-[11px] text-zinc-500">{hourKcal} kcal</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      onAddAtHour(h);
                    }}
                    aria-label={`Add food at ${formatHour(h)}`}
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 active:scale-90 hover:bg-white/[0.07] hover:text-white"
                  >
                    <Plus className="h-4 w-4" />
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
                        <div className="surface-elevated flex items-center justify-between gap-2 rounded-xl px-3 py-2">
                          <button
                            type="button"
                            onClick={() => {
                              haptics.tap();
                              setEditingEntry(entry);
                            }}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div dir="auto" className="truncate text-[13px] font-medium text-white">
                              {entry.foodName}
                            </div>
                            <div className="tabular mt-0.5 text-[11px] text-zinc-400">
                              {entry.servingLabel}
                              {entry.grams > 0 ? ` · ${entry.grams}g` : ''} · P{entry.nutrients.protein} C
                              {entry.nutrients.carbs} F{entry.nutrients.fat}
                            </div>
                          </button>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                haptics.tap();
                                setEditingEntry(entry);
                              }}
                              className="tabular text-[13px] font-semibold text-white"
                            >
                              {entry.nutrients.calories}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                haptics.delete();
                                void deleteFoodLog(entry.id);
                              }}
                              aria-label="Delete entry"
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 hover:bg-rose-500/15 hover:text-rose-400"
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

      <EditLogEntrySheet
        entry={editingEntry}
        onClose={() => setEditingEntry(null)}
      />
    </div>
  );
}
