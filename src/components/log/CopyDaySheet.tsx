import { useEffect, useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { addDays, formatCompactDateLabel, formatHour, toDateKey } from '@/core/dates';
import { sumLogEntries } from '@/core/nutrition';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { DatePickerRow } from '@/components/ui/DatePickerRow';

interface CopyDaySheetProps {
  open: boolean;
  targetDate: string;
  onClose: () => void;
}

export function CopyDaySheet({ open, targetDate, onClose }: CopyDaySheetProps) {
  const { foodLogs, copyFoodLogsToDate } = useAppStore();
  const accents = APP_CONFIG.theme.accents;
  const today = toDateKey();

  const loggedDateSet = useMemo(() => new Set(foodLogs.map((l) => l.date)), [foodLogs]);

  // Recent logged dates (most recent first, excluding targetDate) for 1-tap switching
  const recentLoggedDates = useMemo(() => {
    const dates = Array.from(loggedDateSet)
      .filter((d) => d !== targetDate)
      .sort((a, b) => (a < b ? 1 : -1));
    return dates.slice(0, 4);
  }, [loggedDateSet, targetDate]);

  const defaultSourceDate = useMemo(() => {
    const prev = addDays(targetDate, -1);
    if (loggedDateSet.has(prev)) return prev;
    return recentLoggedDates[0] ?? prev;
  }, [targetDate, loggedDateSet, recentLoggedDates]);

  const [sourceDate, setSourceDate] = useState(defaultSourceDate);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!open) return;
    setSourceDate(defaultSourceDate);
  }, [open, defaultSourceDate]);

  const sourceEntries = useMemo(
    () =>
      foodLogs
        .filter((l) => l.date === sourceDate)
        .sort((a, b) => a.hour - b.hour || a.minute - b.minute),
    [foodLogs, sourceDate]
  );

  // Pre-select all items whenever source date changes (so 1 tap copies the whole day)
  useEffect(() => {
    setSelectedIds(new Set(sourceEntries.map((e) => e.id)));
  }, [sourceEntries]);

  const toggleItem = (id: string) => {
    haptics.tap();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedEntries = useMemo(
    () => sourceEntries.filter((e) => selectedIds.has(e.id)),
    [sourceEntries, selectedIds]
  );

  const selectedTotals = useMemo(() => sumLogEntries(selectedEntries), [selectedEntries]);
  const allSelected = sourceEntries.length > 0 && selectedIds.size === sourceEntries.length;

  const handleCopy = async () => {
    if (selectedEntries.length === 0) return;
    haptics.success();
    await copyFoodLogsToDate(selectedEntries, targetDate);
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      size="medium"
      title={`Copy to ${formatCompactDateLabel(targetDate, today)}`}
    >
      <div className="space-y-3">
        <DatePickerRow
          value={sourceDate}
          onChange={setSourceDate}
          label="From"
          markedDates={loggedDateSet}
        />

        {recentLoggedDates.length > 1 && (
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
            {recentLoggedDates.map((d) => {
              const active = d === sourceDate;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    setSourceDate(d);
                  }}
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-semibold transition-colors active:scale-95 ${
                    active
                      ? 'bg-[#7C6CF6] text-white'
                      : 'bg-white/[0.06] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {formatCompactDateLabel(d, today)}
                </button>
              );
            })}
          </div>
        )}

        {sourceEntries.length === 0 ? (
          <div className="rounded-2xl bg-white/[0.03] px-4 py-8 text-center text-xs text-zinc-500">
            No logged foods on {formatCompactDateLabel(sourceDate, today)}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="tabular text-[11px] text-zinc-400">
                {selectedEntries.length} / {sourceEntries.length} · {selectedTotals.calories} kcal
              </span>
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  setSelectedIds(
                    allSelected ? new Set() : new Set(sourceEntries.map((e) => e.id))
                  );
                }}
                aria-pressed={allSelected}
                className={`h-7 rounded-lg px-2.5 text-[11px] font-semibold transition-colors active:scale-95 ${
                  allSelected
                    ? 'bg-[#7C6CF6]/22 text-[#C4B5FD] hover:bg-[#7C6CF6]/30'
                    : 'bg-white/[0.05] text-zinc-400 hover:bg-white/[0.09] hover:text-zinc-200'
                }`}
              >
                All
              </button>
            </div>

            <div className="space-y-1.5">
              {sourceEntries.map((entry) => {
                const checked = selectedIds.has(entry.id);
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => toggleItem(entry.id)}
                    className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors active:scale-[0.99] ${
                      checked
                        ? 'bg-[#7C6CF6]/18 text-white'
                        : 'bg-white/[0.03] text-zinc-400 opacity-60 hover:opacity-85'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="tabular shrink-0 text-[10px] font-semibold text-zinc-400">
                            {formatHour(entry.hour)}
                          </span>
                          <span dir="auto" className="truncate text-[13px] font-medium text-white">
                            {entry.foodName}
                          </span>
                        </div>
                        <span className="tabular shrink-0 text-[11px] text-zinc-400">
                          {entry.servingLabel}
                        </span>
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
                          <span className="ml-0.5 text-[9.5px] font-medium opacity-75">kcal</span>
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
                    </div>

                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-colors ${
                        checked ? 'bg-[#7C6CF6] text-white' : 'bg-white/[0.08] text-transparent'
                      }`}
                    >
                      <Check className="h-3 w-3 stroke-[3]" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => void handleCopy()}
          disabled={selectedEntries.length === 0}
          aria-label="Copy selected foods"
          className="flex h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-[#7C6CF6] text-sm font-semibold text-white active:scale-[0.98] disabled:opacity-40"
        >
          <Check className="h-4 w-4 stroke-[2.6]" />
          <span>Copy {selectedEntries.length > 0 ? selectedEntries.length : ''}</span>
        </button>
      </div>
    </BottomSheet>
  );
}
