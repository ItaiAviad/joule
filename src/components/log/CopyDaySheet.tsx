import { useCallback, useMemo, useState } from 'react';
import { addDays, formatCompactDateLabel, formatDay, toDateKey } from '@/core/dates';
import { groupByHour, logsOfDay, sumLogEntries } from '@/core/nutrition';
import { haptics } from '@/core/haptics';
import { afterSheetExit } from '@/core/motion';
import { copyLogs } from '@/store/logActions';
import { useAppStore } from '@/store/useAppStore';
import type { FoodLogEntry } from '@/types/nutrition';
import { SubmitButton } from '@/components/ui/SubmitButton';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { DatePickerRow } from '@/components/ui/DatePickerRow';
import { Segmented } from '@/components/ui/Segmented';
import { SteadyNumber } from '@/components/ui/SteadyNumber';
import { useOnSheetClosed } from '@/hooks/useOnSheetClosed';
import { usePressNow } from '@/hooks/usePressNow';
import { useSelection } from '@/hooks/useSelection';
import { useSettledStore } from '@/hooks/useSettledStore';
import { HourHeader } from './HourHeader';
import { LogRow } from './LogRow';

const DAYS_SHOWN = 2;

interface CopyDaySheetProps {
  open: boolean;
  onClose: () => void;
}

export function CopyDaySheet({ open, onClose }: CopyDaySheetProps) {
  // Ready before the first open. While hidden it follows a moment later, so it never slows a change of the day
  const settled = useSettledStore(['foodLogs', 'selectedDate', 'profile']);
  const { foodLogs, selectedDate: targetDate, profile } = open ? useAppStore.getState() : settled;
  const today = toDateKey();

  const loggedDateSet = useMemo(() => new Set(foodLogs.map((l) => l.date)), [foodLogs]);

  // The last days with food before the open one, oldest first, as in a calendar. Two fit beside the date.
  const nearDates = useMemo(() => {
    const dates = [...loggedDateSet].sort();
    const before = dates.filter((d) => d < targetDate).slice(-DAYS_SHOWN);
    return before.length > 0 ? before : dates.filter((d) => d > targetDate).slice(0, DAYS_SHOWN);
  }, [loggedDateSet, targetDate]);
  const nearest = nearDates.filter((d) => d < targetDate).pop() ?? nearDates[0] ?? addDays(targetDate, -1);

  // Most of the time only a few foods are copied, so each day starts with none. A day keeps its choice
  // while the sheet is open.
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const { selectedIds, toggle, takeBack, clear } = useSelection();
  const sourceDate = pickedDate ?? nearest;
  useOnSheetClosed(open, () => {
    setPickedDate(null);
    clear();
  });

  const sourceEntries = useMemo(() => logsOfDay(foodLogs, sourceDate), [foodLogs, sourceDate]);
  const byHour = useMemo(() => [...groupByHour(sourceEntries)], [sourceEntries]);
  const pressRow = useCallback((entry: FoodLogEntry) => {
    haptics.tap();
    toggle([entry]);
  }, [toggle]);

  const selectedEntries = useMemo(() => sourceEntries.filter((e) => selectedIds.has(e.id)), [sourceEntries, selectedIds]);
  const allSelected = sourceEntries.length > 0 && selectedEntries.length === sourceEntries.length;

  const pressAll = usePressNow(() => {
    haptics.tap();
    toggle(sourceEntries);
  }, takeBack);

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
      size="full"
      keepMounted
      footer={
        // Always in sight, so the choice and its calories are clear while the list scrolls
        <div className="space-y-2.5">
          <div className="flex items-center justify-between pl-1">
            <span className="tabular flex gap-5 text-xs text-zinc-400">
              <span>
                <SteadyNumber className="font-semibold text-white" value={selectedEntries.length} max={sourceEntries.length} /> /{' '}
                {sourceEntries.length}
              </span>
              <span>
                <SteadyNumber
                  className="font-semibold text-white"
                  value={sumLogEntries(selectedEntries).calories}
                  max={sumLogEntries(sourceEntries).calories}
                />{' '}
                kcal
              </span>
            </span>
            <button
              type="button"
              {...pressAll}
              disabled={sourceEntries.length === 0}
              aria-pressed={allSelected}
              className={`h-8 rounded-xl px-3.5 text-xs font-semibold transition-colors active:scale-95 disabled:opacity-40 ${
                allSelected ? 'glass-pill-violet' : 'glass-btn text-zinc-300 hover:text-white'
              }`}
            >
              All
            </button>
          </div>
          <SubmitButton label="Copy selected foods" onClick={handleCopy} disabled={selectedEntries.length === 0} />
        </div>
      }
    >
      <div className="space-y-3">
        <div className="flex gap-1.5">
          <div className="min-w-0 flex-1">
            <DatePickerRow value={sourceDate} onChange={setPickedDate} compact dateOnly markedDates={loggedDateSet} />
          </div>
          {nearDates.length > 0 && (
            <Segmented
              label="Recent days"
              options={nearDates.map((d) => ({ id: d, label: formatDay(d, today) }))}
              value={sourceDate}
              onChange={setPickedDate}
              className="h-12! min-w-0 flex-1"
            />
          )}
        </div>

        {sourceEntries.length === 0 ? (
          <div className="rounded-2xl bg-white/[0.03] px-4 py-8 text-center text-xs text-zinc-500">
            No logged foods on {formatCompactDateLabel(sourceDate, today)}
          </div>
        ) : (
          <div className="space-y-4 pt-1">
            {/* Keys by place: another day changes the texts of these rows instead of building new ones, which flash */}
            {byHour.map(([hour, entries], place) => (
              <div key={place}>
                <HourHeader
                  hour={hour}
                  entries={entries}
                  selecting
                  selected={entries.every((e) => selectedIds.has(e.id))}
                  showTotals={profile.showHourTotals !== false}
                  onPress={() => toggle(entries)}
                  onLeave={takeBack}
                />
                <div className="space-y-2 pt-2">
                  {entries.map((entry, row) => (
                    <LogRow
                      key={row}
                      entry={entry}
                      showTime={Boolean(profile.showExactLogTime)}
                      selected={selectedIds.has(entry.id)}
                      onPress={pressRow}
                      onLeave={takeBack}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
