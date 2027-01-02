import { memo } from 'react';
import { formatTime } from '@/core/dates';
import { entryDetail } from '@/core/foodDb';
import { portionShort } from '@/core/portions';
import { FoodLine } from '@/components/food/FoodLine';
import { SwipeRow } from '@/components/ui/SwipeRow';
import { usePressNow } from '@/hooks/usePressNow';
import type { FoodLogEntry } from '@/types/nutrition';

interface LogRowProps {
  entry: FoodLogEntry;
  showTime: boolean;
  /** Swipe to copy or delete */
  swipe?: boolean;
  /** Null outside selection mode */
  selected: boolean | null;
  lifted?: boolean;
  /** Must be stable: rows re-render only when their own data changes */
  onPress: (entry: FoodLogEntry) => void;
  /** With it a tap selects before the finger lifts; this takes it back when a scroll follows */
  onLeave?: () => void;
  onHoldStart?: (entry: FoodLogEntry, e: React.PointerEvent) => void;
  onDelete?: (entry: FoodLogEntry) => void;
  onCopy?: (entry: FoodLogEntry) => void;
}

/** One logged food in the timeline and in Copy from. Its numbers sit in the same columns as the hour totals above. */
export const LogRow = memo(function LogRow({
  entry,
  showTime,
  swipe = false,
  selected,
  lifted = false,
  onPress,
  onLeave,
  onHoldStart,
  onDelete,
  onCopy,
}: LogRowProps) {
  const press = usePressNow(() => onPress(entry), () => onLeave?.(), Boolean(onLeave));
  return (
    <SwipeRow disabled={!swipe} onDelete={() => onDelete?.(entry)} onCopy={() => onCopy?.(entry)}>
      <button
        type="button"
        aria-pressed={selected ?? undefined}
        {...press}
        onPointerDown={(e) => {
          press.onPointerDown(e);
          onHoldStart?.(entry, e);
        }}
        className={`glass-tile relative block w-full rounded-2xl px-3 py-2.5 text-left select-none ${
          lifted ? 'opacity-35' : ''
        }`}
      >
        {selected && <span className="absolute inset-0 rounded-2xl bg-accent/20 ring-1 ring-accent/60 ring-inset" />}
        <FoodLine
          name={entry.foodName}
          detail={entryDetail(entry)}
          before={
            showTime && (
              <span className="tabular shrink-0 text-[0.76rem] font-medium text-zinc-500">
                {formatTime(entry.hour, entry.minute)}
              </span>
            )
          }
          selected={selected}
          portion={portionShort(entry.servingLabel, entry.grams)}
          nutrients={entry.nutrients}
        />
      </button>
    </SwipeRow>
  );
});
