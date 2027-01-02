import { Check, Plus } from 'lucide-react';
import { formatHour } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { sumLogEntries } from '@/core/nutrition';
import { MacroColumns } from '@/components/ui/MacroLine';
import { usePressNow } from '@/hooks/usePressNow';
import type { FoodLogEntry } from '@/types/nutrition';

interface HourHeaderProps {
  hour: number;
  entries: FoodLogEntry[];
  /** The hour selects its foods instead of adding one */
  selecting: boolean;
  /** All foods of the hour are selected */
  selected?: boolean;
  /** A food is held over this hour */
  target?: boolean;
  showTotals: boolean;
  onPress: () => void;
  /** Takes the last selection back when the finger goes on to scroll */
  onLeave: () => void;
}

/** An hour above its foods, with their totals. The whole line is one button, so either thumb reaches it. */
export function HourHeader({ hour, entries, selecting, selected = false, target = false, showTotals, onPress, onLeave }: HourHeaderProps) {
  const press = usePressNow(
    () => {
      // Opening Add food or the scanner feels like the + button
      haptics.pick();
      onPress();
    },
    onLeave,
    selecting
  );
  return (
    <button
      type="button"
      aria-label={selecting ? `Select ${formatHour(hour)}` : `Add food at ${formatHour(hour)}`}
      aria-pressed={selecting ? selected : undefined}
      disabled={selecting && entries.length === 0}
      {...press}
      className="group relative flex w-full items-center justify-between before:absolute before:-inset-x-2 before:-inset-y-2"
    >
      <span
        className={`flex h-8 items-center gap-1.5 rounded-xl pr-2 pl-2.5 group-active:scale-95 ${selected ? 'glass-pill-violet' : 'glass-btn'}`}
      >
        <span
          className={`tabular text-[0.8rem] font-semibold ${
            target ? 'text-accent-pale' : entries.length > 0 ? 'text-white' : 'text-zinc-400'
          }`}
        >
          {formatHour(hour)}
        </span>
        {selecting ? (
          <Check className={`h-3.5 w-3.5 stroke-[2.4] ${selected ? 'text-white' : 'text-zinc-400'}`} />
        ) : (
          <Plus className="h-3.5 w-3.5 stroke-[2.4] text-accent-soft" />
        )}
      </span>
      {showTotals && entries.length > 0 && (
        // The same right edge as the foods below, which puts all numbers in one column
        <span className="pr-3">
          <MacroColumns nutrients={sumLogEntries(entries)} />
        </span>
      )}
    </button>
  );
}
