import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Plus } from 'lucide-react';
import { currentTimeSlot, formatHour, toDateKey } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { afterSheetExit } from '@/core/motion';
import { displayAmount, sumLogEntries } from '@/core/nutrition';
import { useBackHandler } from '@/hooks/useBackHandler';
import { useHoldDrag } from '@/hooks/useHoldDrag';
import { copyLogs, deleteLogs, moveLogs } from '@/store/logActions';
import { useDayTargets, useStorePick } from '@/store/useAppStore';
import { AnimatedCard, AnimatedRow, AnimatedRows } from '@/components/ui/AnimatedRows';
import { MacroColumns } from '@/components/ui/MacroLine';
import { MacroTiles, macroTiles } from '@/components/ui/MacroTiles';
import { NutrientBreakdownSheet } from '@/components/nutrients/NutrientBreakdownSheet';
import type { FoodLogEntry, NutrientProfile } from '@/types/nutrition';
import { BottomDock } from './BottomDock';
import { CopyToSheet } from './CopyToSheet';
import { EditLogEntrySheet } from './EditLogEntrySheet';
import { LogRow } from './LogRow';
import { NutrientStrip } from './NutrientStrip';
import { showsAllLogHours } from './logPrefs';
import { SelectionBar } from './SelectionBar';

interface HourlyTimelineProps {
  /** False while the page waits beside the one on screen */
  active: boolean;
  onAddAtHour: (hour: number) => void;
  onOpenNutrients: () => void;
  onCreateRecipe: (entries: FoodLogEntry[]) => void;
}

const ALL_HOURS = Array.from({ length: 24 }, (_, i) => i);
const NONE: ReadonlySet<string> = new Set();

export function HourlyTimeline({ active, onAddAtHour, onOpenNutrients, onCreateRecipe }: HourlyTimelineProps) {
  const { foodLogs, selectedDate, profile } = useStorePick('foodLogs', 'selectedDate', 'profile');
  const targets = useDayTargets();
  const [selectedNutrient, setSelectedNutrient] = useState<keyof NutrientProfile | null>(null);
  const [editingEntry, setEditingEntry] = useState<FoodLogEntry | null>(null);
  const [copying, setCopying] = useState<FoodLogEntry[] | null>(null);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(NONE);

  const dayLogs = useMemo(
    () =>
      foodLogs
        .filter((l) => l.date === selectedDate)
        .sort(
          (a, b) =>
            a.hour - b.hour ||
            a.minute - b.minute ||
            // Newest first; a fixed order puts a food back in its own place after Undo
            b.createdAt.localeCompare(a.createdAt) ||
            a.id.localeCompare(b.id)
        ),
    [foodLogs, selectedDate]
  );
  const selected = useMemo(() => dayLogs.filter((e) => selectedIds.has(e.id)), [dayLogs, selectedIds]);
  const selecting = selected.length > 0;
  const clearSelection = () => setSelectedIds(NONE);

  useBackHandler(selecting, clearSelection);
  useEffect(clearSelection, [selectedDate, active]);

  const toggle = (entries: FoodLogEntry[]) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const allIn = entries.every((e) => next.has(e.id));
      for (const e of entries) if (allIn) next.delete(e.id); else next.add(e.id);
      return next;
    });

  /** Holding a selected food takes the whole selection along */
  const groupOf = (entry: FoodLogEntry) => (selectedIds.has(entry.id) ? selected : [entry]);

  const {
    listRef,
    ghostRef,
    held,
    overSlot,
    dragging,
    cancelRef,
    overCancel,
    cancelDrag,
    onHoldStart,
    justHeld,
  } = useHoldDrag<FoodLogEntry>({
    slotOf: (entry) => entry.hour,
    onHold: (entry) => toggle([entry]),
    onDrop: (entry, hour) => {
      moveLogs(groupOf(entry), hour);
      clearSelection();
    },
  });
  useBackHandler(held !== null, cancelDrag);
  const heldGroup = held ? groupOf(held) : [];

  // Rows are memoized, so they get handlers that never change and read the newest state here
  const latest = useRef({ selecting, toggle, justHeld });
  latest.current = { selecting, toggle, justHeld };
  const onPress = useCallback((entry: FoodLogEntry) => {
    if (latest.current.justHeld()) return;
    haptics.tap();
    if (latest.current.selecting) latest.current.toggle([entry]);
    else setEditingEntry(entry);
  }, []);
  const onDelete = useCallback((entry: FoodLogEntry) => deleteLogs([entry]), []);
  const onCopy = useCallback((entry: FoodLogEntry) => copyLogs([entry], entry.date), []);

  const byHour = useMemo(() => {
    const map = new Map<number, FoodLogEntry[]>();
    for (const entry of dayLogs) map.set(entry.hour, [...(map.get(entry.hour) ?? []), entry]);
    return map;
  }, [dayLogs]);

  const usualHours = useMemo(() => {
    if (showsAllLogHours(profile)) return ALL_HOURS;
    if (byHour.size > 0) return [...byHour.keys()].sort((a, b) => a - b);
    // Empty day: show a single clean slot at current hour (today) or 12:00 (other days)
    return [selectedDate === toDateKey() ? currentTimeSlot().hour : 12];
  }, [profile, byHour, selectedDate]);
  // Every hour is a drop target while a food is held
  const hours = held ? ALL_HOURS : usualHours;

  const totals = sumLogEntries(dayLogs);
  const showHourTotals = profile.showHourTotals !== false;
  const swipe = profile.logRowSwipeActions !== false && !held && !selecting;

  return (
    <div className="space-y-4">
      <MacroTiles
        calories={totals.calories}
        calorieTarget={targets.calories}
        tiles={macroTiles(totals, targets)}
        onSelect={setSelectedNutrient}
      />

      <NutrientStrip totals={totals} onOpenAll={onOpenNutrients} onSelect={setSelectedNutrient} />

      {/* Hours of the day */}
      <div ref={listRef}>
        <AnimatedCard key={selectedDate} surface="surface-well">
          <AnimatedRows className="divide-y divide-white/[0.14]" instant={held !== null}>
            {hours.map((h) => {
              const entries = byHour.get(h) ?? [];
              const isTarget = held !== null && overSlot === h;
              const temporary = !usualHours.includes(h);

              return (
                <AnimatedRow key={h}>
                  <div
                    data-hour-slot={h}
                    className={`px-4 transition-colors duration-100 ${
                      temporary ? 'py-2.5' : entries.length > 0 ? 'pt-5 pb-6' : 'py-5'
                    } ${
                      isTarget ? 'bg-accent/22' : ''
                    }`}
                  >
                    {temporary ? (
                      <span
                        className={`tabular block text-[0.8rem] font-semibold ${isTarget ? 'text-accent-pale' : 'text-zinc-400'}`}
                      >
                        {formatHour(h)}
                      </span>
                    ) : (
                      // The whole line is one button, so either thumb reaches it
                      <button
                        type="button"
                        aria-label={selecting ? `Select ${formatHour(h)}` : `Add food at ${formatHour(h)}`}
                        // In selection mode an hour selects all of its foods
                        disabled={selecting && entries.length === 0}
                        onClick={() => {
                          // Opening Add food or the scanner feels like the + button
                          haptics.pick();
                          if (selecting) toggle(entries);
                          else onAddAtHour(h);
                        }}
                        className="group relative flex w-full items-center justify-between before:absolute before:-inset-x-4 before:-inset-y-2"
                      >
                        <span className="glass-btn flex h-8 items-center gap-1.5 rounded-xl pr-2 pl-2.5 group-active:scale-95">
                          <span
                            className={`tabular text-[0.8rem] font-semibold ${
                              isTarget ? 'text-accent-pale' : entries.length > 0 ? 'text-white' : 'text-zinc-400'
                            }`}
                          >
                            {formatHour(h)}
                          </span>
                          {selecting ? (
                            <Check className="h-3.5 w-3.5 stroke-[2.4] text-zinc-400" />
                          ) : (
                            <Plus className="h-3.5 w-3.5 stroke-[2.4] text-accent-soft" />
                          )}
                        </span>
                        {showHourTotals && entries.length > 0 && (
                          // The same right edge as the foods below, which puts all numbers in one column
                          <span className="pr-3">
                            <MacroColumns nutrients={sumLogEntries(entries)} format={displayAmount} />
                          </span>
                        )}
                      </button>
                    )}

                    <div className={entries.length > 0 ? 'mt-2 -mb-2' : ''}>
                      <AnimatedRows instant={held !== null}>
                        {entries.map((entry) => (
                          <AnimatedRow key={entry.id} className="pb-2">
                            <LogRow
                              entry={entry}
                              showTime={Boolean(profile.showExactLogTime)}
                              swipe={swipe}
                              selected={selecting ? selectedIds.has(entry.id) : null}
                              lifted={heldGroup.includes(entry)}
                              onPress={onPress}
                              onHoldStart={onHoldStart}
                              onDelete={onDelete}
                              onCopy={onCopy}
                            />
                          </AnimatedRow>
                        ))}
                      </AnimatedRows>
                    </div>
                  </div>
                </AnimatedRow>
              );
            })}
          </AnimatedRows>
        </AnimatedCard>
      </div>

      {dragging && (
        <BottomDock>
          <div
            ref={cancelRef}
            className={`glass-floating glass-solid mx-auto flex h-15 max-w-2xl items-center justify-center rounded-[24px] text-sm font-semibold transition-colors duration-100 ${
              overCancel ? 'text-rose-200' : 'text-zinc-300'
            }`}
            style={{ backgroundColor: overCancel ? '#5a2f42' : undefined }}
          >
            Cancel
          </div>
        </BottomDock>
      )}

      {/* Follows the finger; on the body, so page transforms do not shift it */}
      {held &&
        createPortal(
          <div
            ref={ghostRef}
            className={`pointer-events-none fixed top-0 left-0 z-[9999] flex max-w-[270px] items-center gap-2 rounded-2xl bg-[#2f3449] px-3.5 py-2.5 shadow-[0_16px_40px_rgba(0,0,0,0.7)] ring-1 ring-accent/60 transition-opacity duration-100 ${
              overCancel ? 'opacity-0' : ''
            }`}
            style={{ transform: 'translate3d(-999px, 0, 0)' }}
          >
            <span dir="auto" className="truncate text-xs font-semibold text-white">
              {heldGroup.length > 1 ? `${heldGroup.length} foods` : held.foodName}
            </span>
            {overSlot !== null && (
              <span className="tabular shrink-0 glass-accent-violet rounded-lg px-2 py-0.5 text-[0.72rem] font-semibold text-white">
                {formatHour(overSlot)}
              </span>
            )}
          </div>,
          document.body
        )}

      {selecting && active && (
        <SelectionBar
          count={selected.length}
          calories={sumLogEntries(selected).calories}
          allSelected={selected.length === dayLogs.length}
          onToggleAll={() => toggle(dayLogs)}
          onRecipe={() => {
            onCreateRecipe(selected);
            clearSelection();
          }}
          onCopy={() => setCopying(selected)}
          onDelete={() => {
            haptics.delete();
            deleteLogs(selected);
            clearSelection();
          }}
        />
      )}

      <CopyToSheet
        entries={copying}
        onClose={() => setCopying(null)}
        onCopy={(entries, date, hour) => {
          setCopying(null);
          clearSelection();
          afterSheetExit(() => copyLogs(entries, date, hour));
        }}
      />
      <NutrientBreakdownSheet
        nutrient={selectedNutrient}
        dayLogs={dayLogs}
        onClose={() => setSelectedNutrient(null)}
      />
      <EditLogEntrySheet entry={editingEntry} onClose={() => setEditingEntry(null)} />
    </div>
  );
}
