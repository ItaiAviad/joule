import { memo } from 'react';
import { Check } from 'lucide-react';
import { formatTime } from '@/core/dates';
import { displayAmount } from '@/core/nutrition';
import { portionShort } from '@/core/portions';
import { MacroColumns } from '@/components/ui/MacroLine';
import { SwipeRow } from '@/components/ui/SwipeRow';
import type { FoodLogEntry } from '@/types/nutrition';

interface LogRowProps {
  entry: FoodLogEntry;
  showTime: boolean;
  /** Swipe to copy or delete */
  swipe: boolean;
  /** Null outside selection mode */
  selected: boolean | null;
  lifted: boolean;
  /** Must be stable: rows re-render only when their own data changes */
  onPress: (entry: FoodLogEntry) => void;
  onHoldStart: (entry: FoodLogEntry, e: React.PointerEvent) => void;
  onDelete: (entry: FoodLogEntry) => void;
  onCopy: (entry: FoodLogEntry) => void;
}

/** One logged food in the timeline. Its numbers sit in the same columns as the hour totals above. */
export const LogRow = memo(function LogRow({
  entry,
  showTime,
  swipe,
  selected,
  lifted,
  onPress,
  onHoldStart,
  onDelete,
  onCopy,
}: LogRowProps) {
  return (
    <SwipeRow disabled={!swipe} onDelete={() => onDelete(entry)} onCopy={() => onCopy(entry)}>
      <button
        type="button"
        aria-pressed={selected ?? undefined}
        onPointerDown={(e) => onHoldStart(entry, e)}
        onClick={() => onPress(entry)}
        className={`glass-tile relative block w-full rounded-2xl px-3 py-2.5 text-left select-none ${
          lifted ? 'opacity-35' : ''
        }`}
      >
        {selected && <span className="absolute inset-0 rounded-2xl bg-accent/20 ring-1 ring-accent/60 ring-inset" />}
        <span className="relative flex items-center gap-1.5">
          {showTime && (
            <span className="tabular shrink-0 text-[0.76rem] font-medium text-zinc-500">
              {formatTime(entry.hour, entry.minute)}
            </span>
          )}
          <span dir="auto" className="min-w-0 flex-1 truncate text-left text-sm font-medium text-white">
            {entry.foodName}
          </span>
          {selected !== null && (
            <span
              key={String(selected)}
              className={`animate-popover-in flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full ${
                selected ? 'glass-accent-violet text-white' : 'ring-1 ring-white/25 ring-inset'
              }`}
            >
              {selected && <Check className="h-3 w-3 stroke-[3]" />}
            </span>
          )}
        </span>
        <span className="relative mt-1 flex items-center justify-between">
          <bdi className="tabular min-w-0 flex-1 overflow-hidden text-[0.7rem] whitespace-nowrap text-zinc-400">
            {portionShort(entry.servingLabel, entry.grams)}
          </bdi>
          {/* Keeps its width, so the numbers of all rows and of the hour share their columns */}
          <span className="shrink-0">
            <MacroColumns nutrients={entry.nutrients} format={displayAmount} />
          </span>
        </span>
      </button>
    </SwipeRow>
  );
});
