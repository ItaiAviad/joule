import { useEffect, useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { addDays, formatCompactDateLabel, formatHour, toDateKey } from '@/core/dates';
import { displayAmount, sumLogEntries } from '@/core/nutrition';
import { portionText } from '@/core/portions';
import { haptics } from '@/core/haptics';
import { afterSheetExit } from '@/core/motion';
import { copyLogs } from '@/store/logActions';
import { useStorePick } from '@/store/useAppStore';
import { MacroLine } from '@/components/ui/MacroLine';
import { SubmitButton } from '@/components/ui/SubmitButton';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { DatePickerRow } from '@/components/ui/DatePickerRow';

interface CopyDaySheetProps {
  open: boolean;
  onClose: () => void;
}

export function CopyDaySheet({ open, onClose }: CopyDaySheetProps) {
  const { foodLogs, selectedDate: targetDate } = useStorePick('foodLogs', 'selectedDate');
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

  const handleCopy = () => {
    if (selectedEntries.length === 0) return;
    haptics.success();
    onClose();
    afterSheetExit(() => copyLogs(selectedEntries, targetDate));
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      size="medium"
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
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-[0.76rem] font-semibold transition-colors active:scale-95 ${
                    active
                      ? 'glass-pill-violet'
                      : 'glass-btn text-zinc-300 hover:text-white'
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
              <span className="tabular text-[0.76rem] text-zinc-400">
                {selectedEntries.length} / {sourceEntries.length}
                <span className="mx-1.5 text-zinc-600">·</span>
                {selectedTotals.calories} kcal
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
                className={`h-7 rounded-lg px-2.5 text-[0.76rem] font-semibold transition-colors active:scale-95 ${
                  allSelected
                    ? 'glass-pill-violet'
                    : 'glass-btn text-zinc-300 hover:text-white'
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
                        ? 'bg-accent/18 text-white'
                        : 'bg-white/[0.03] text-zinc-400 opacity-60 hover:opacity-85'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="tabular shrink-0 text-[0.7rem] font-semibold text-zinc-400">
                            {formatHour(entry.hour)}
                          </span>
                          <span dir="auto" className="truncate text-[0.84rem] font-medium text-white">
                            {entry.foodName}
                          </span>
                        </div>
                        <span className="tabular shrink-0 text-[0.76rem] text-zinc-400">
                          {portionText(entry.servingLabel, entry.grams)}
                        </span>
                      </div>
                      <MacroLine nutrients={entry.nutrients} format={displayAmount} />
                    </div>

                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-colors ${
                        checked ? 'glass-accent-violet text-white' : 'bg-white/[0.08] text-transparent'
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

        <SubmitButton
          label="Copy selected foods"
          onClick={handleCopy}
          disabled={selectedEntries.length === 0}
        >
          <Check className="h-4 w-4 stroke-[2.6]" />
          <span>Copy {selectedEntries.length > 0 ? selectedEntries.length : ''}</span>
        </SubmitButton>
      </div>
    </BottomSheet>
  );
}
