import { PieChart } from 'lucide-react';
import { haptics } from '@/core/haptics';
import { NUTRIENT_META_BY_KEY, type TrackableNutrientKey } from '@/core/nutrientsCatalog';
import { displayAmount } from '@/core/nutrition';
import { useLongPress } from '@/hooks/useLongPress';
import { useAppStore } from '@/store/useAppStore';
import { showUndo } from '@/store/useToast';
import { usePinnedNutrients } from '@/hooks/usePinnedNutrients';
import type { NutrientProfile } from '@/types/nutrition';

interface NutrientStripProps {
  totals: NutrientProfile;
  onOpenAll: () => void;
  onSelect: (nutrient: keyof NutrientProfile) => void;
}

/**
 * One line under the macros: the button for all nutrients, always at the same place, then the
 * pinned ones. Any number can be pinned; the line never wraps, it scrolls sideways.
 */
export function NutrientStrip({ totals, onOpenAll, onSelect }: NutrientStripProps) {
  const { pinned, togglePin } = usePinnedNutrients();
  // The same hold as in the Nutrients sheet
  const press = useLongPress<TrackableNutrientKey>(onSelect, (key) => {
    togglePin(key);
    showUndo('Unpinned', () => void useAppStore.getState().updateProfile({ pinnedLogNutrients: pinned }));
  });

  return (
    <div className="flex h-9 gap-1.5">
      <button
        type="button"
        onClick={() => {
          haptics.tap();
          onOpenAll();
        }}
        aria-label="Nutrients"
        // The press area is larger than the button
        className="glass-btn relative flex w-12 shrink-0 items-center justify-center rounded-xl active:scale-95 before:absolute before:-inset-x-3 before:-inset-y-2.5"
      >
        <PieChart className="h-4.5 w-4.5 text-accent-soft" />
      </button>
      {/* Reaches the screen edge at the right; at the left the tiles fade out before the button */}
      <div
        data-scroll-x
        className="-my-3 -mr-3.5 flex min-w-0 flex-1 gap-2 overflow-x-auto overscroll-x-contain py-3 pr-3.5 pl-2 [mask-image:linear-gradient(to_right,transparent,black_8px)]"
      >
        {pinned.map((key) => {
          const { shortLabel, unit } = NUTRIENT_META_BY_KEY[key];
          return (
            <button
              key={key}
              type="button"
              {...press(key)}
              className="glass-tile-violet tabular flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-[0.76rem] whitespace-nowrap select-none active:scale-95"
            >
              <span className="font-medium text-[#D4B8FF]">{shortLabel}</span>
              <span className="font-semibold text-white">
                {displayAmount(totals[key] ?? 0)}
                <span className="ml-0.5 text-[0.7rem] font-normal text-zinc-400">{unit}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
