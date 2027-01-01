import { useState } from 'react';
import { NUTRIENT_SECTION_ORDER, TRACKABLE_NUTRIENTS } from '@/core/nutrientsCatalog';
import { preciseAmount } from '@/core/nutrition';
import { haptics } from '@/core/haptics';
import { Collapsible } from '@/components/ui/Collapsible';
import { useStorePick } from '@/store/useAppStore';
import type { NutrientProfile } from '@/types/nutrition';

/**
 * Every nutrient of one portion below the macros. Put it last in a sheet: it is the only part whose
 * height changes. It opens by itself and stays as the user leaves it.
 */
export function FoodNutrients({ nutrients }: { nutrients: NutrientProfile }) {
  const { profile, updateProfile } = useStorePick('profile', 'updateProfile');
  const [showAll, setShowAll] = useState(false);
  const known = TRACKABLE_NUTRIENTS.filter((n) => (nutrients[n.key] ?? 0) > 0);
  if (known.length === 0) return null;

  const open = profile.foodNutrientsOpen !== false;
  const shown = showAll ? TRACKABLE_NUTRIENTS : known;

  return (
    <Collapsible
      title="Nutrients"
      count={known.length}
      open={open}
      onToggle={() => void updateProfile({ foodNutrientsOpen: !open })}
      action={
        open && (
          <button
            type="button"
            aria-pressed={showAll}
            onClick={() => {
              haptics.tap();
              setShowAll((v) => !v);
            }}
            className={`rounded-lg px-2.5 py-1 text-[0.72rem] font-medium ${
              showAll ? 'glass-pill-violet' : 'glass-btn text-zinc-300'
            }`}
          >
            Show all
          </button>
        )
      }
    >
      <div className="space-y-3 px-4 pt-3 pb-3.5">
        {NUTRIENT_SECTION_ORDER.map((section) => {
          const items = shown.filter((n) => n.section === section);
          if (items.length === 0) return null;
          return (
            <div key={section}>
              <div className="section-label">{section}</div>
              <div className="divide-y divide-white/[0.05]">
                {items.map(({ key, label, unit }) => {
                  const value = nutrients[key];
                  return (
                    <div key={key} className="flex items-center justify-between py-2 text-xs">
                      <span className="text-zinc-300">{label}</span>
                      <span className={`tabular font-semibold ${value ? 'text-white' : 'text-zinc-600'}`}>
                        {value === undefined ? '–' : preciseAmount(value)}
                        {value !== undefined && <span className="ml-0.5 font-normal text-zinc-500">{unit}</span>}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </Collapsible>
  );
}
