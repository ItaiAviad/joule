import { memo } from 'react';
import { Check } from 'lucide-react';
import { formatTime } from '@/core/dates';
import { displayAmount } from '@/core/nutrition';
import { portionText } from '@/core/portions';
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
        className={`surface-elevated relative block w-full rounded-xl px-3 py-2.5 text-left select-none ${
          lifted ? 'opacity-35' : ''
        }`}
      >
        {selected && <span className="absolute inset-0 rounded-xl bg-accent/20 ring-1 ring-accent/60 ring-inset" />}
        <span className="relative flex items-baseline justify-between gap-2">
          <span className="flex min-w-0 items-baseline gap-1.5">
            {showTime && (
              <span className="tabular shrink-0 text-[0.76rem] font-medium text-zinc-500">
                {formatTime(entry.hour, entry.minute)}
              </span>
            )}
            <span dir="auto" className="truncate text-[0.84rem] font-medium text-white">
              {entry.foodName}
            </span>
          </span>
          <span className="tabular max-w-[45%] shrink-0 truncate text-[0.76rem] text-zinc-400">
            {portionText(entry.servingLabel, entry.grams)}
          </span>
        </span>
        {/* The right gap matches the hour's + button, which puts both rows of numbers in one column */}
        <span className="relative mt-1 flex justify-end pr-6">
          <MacroColumns nutrients={entry.nutrients} format={displayAmount} />
        </span>
        {selected !== null && (
          <span
            className={`absolute right-2.5 bottom-2.5 flex h-4.5 w-4.5 items-center justify-center rounded-full ${
              selected ? 'bg-accent text-white' : 'ring-1 ring-white/25 ring-inset'
            }`}
          >
            {selected && <Check className="h-3 w-3 stroke-[3]" />}
          </span>
        )}
      </button>
    </SwipeRow>
  );
});
