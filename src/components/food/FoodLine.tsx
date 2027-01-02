import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { MacroColumns, type Macros } from '@/components/ui/MacroLine';

interface FoodLineProps {
  name: string;
  /** Color class of the name */
  tone?: string;
  /** Brand or a note behind the name: only when there is room, the name comes first */
  detail?: string;
  /** Before the name, such as the time */
  before?: ReactNode;
  /** Draws a check mark; null or nothing outside a selection */
  selected?: boolean | null;
  portion: string;
  /** The portion is only what the numbers stand for, not what the user took */
  faint?: boolean;
  nutrients: Macros;
}

/**
 * The two lines of every food in every list. The name has the whole first line; below it the
 * portion, and kcal and macros in columns, so that the rows of a list compare at a glance.
 */
export function FoodLine({ name, tone = 'text-white', detail, before, selected = null, portion, faint, nutrients }: FoodLineProps) {
  return (
    <>
      <span className="relative flex items-center gap-1.5">
        {before}
        {/* A detail without room for a few letters wraps to a second line, which is cut off */}
        <span className="flex h-5 min-w-0 flex-1 flex-wrap gap-x-2 overflow-hidden text-left text-sm leading-5">
          <span dir="auto" className={`max-w-full truncate text-left font-medium ${tone}`}>
            {name}
          </span>
          {detail && (
            <span dir="auto" className="min-w-0 flex-[1_1_3.5rem] truncate text-left text-[0.76rem] text-zinc-500">
              {detail}
            </span>
          )}
        </span>
        {selected !== null && (
          // No motion: a whole day of them at once makes the phone redraw the list
          <span
            className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full ${
              selected ? 'glass-accent-violet text-white' : 'ring-1 ring-white/25 ring-inset'
            }`}
          >
            {selected && <Check className="h-3 w-3 stroke-[3]" />}
          </span>
        )}
      </span>
      <span className="relative mt-1 flex items-center justify-between">
        <bdi
          className={`tabular min-w-0 flex-1 overflow-hidden text-left text-[0.7rem] whitespace-nowrap ${
            faint ? 'text-zinc-500' : 'text-zinc-300'
          }`}
        >
          {portion}
        </bdi>
        {/* Keeps its width, so the numbers of all rows share their columns */}
        <span className="shrink-0">
          <MacroColumns nutrients={nutrients} />
        </span>
      </span>
    </>
  );
}
