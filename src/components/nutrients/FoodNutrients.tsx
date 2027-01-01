import { NUTRIENT_SECTION_ORDER, TRACKABLE_NUTRIENTS } from '@/core/nutrientsCatalog';
import { preciseAmount } from '@/core/nutrition';
import type { NutrientProfile } from '@/types/nutrition';

interface FoodNutrientsProps {
  /** Values of the portion */
  nutrients: NutrientProfile;
  /** What the food reports. It decides the rows, so they stay while the amount is empty. */
  reported?: NutrientProfile;
}

/** Every other nutrient that a food reports, below its macros. Nothing when it reports none. */
export function FoodNutrients({ nutrients, reported = nutrients }: FoodNutrientsProps) {
  const known = TRACKABLE_NUTRIENTS.filter((n) => (reported[n.key] ?? 0) > 0);
  if (known.length === 0) return null;

  return (
    <div className="surface-card space-y-3 rounded-2xl px-4 pt-3.5 pb-2">
      {NUTRIENT_SECTION_ORDER.map((section) => {
        const items = known.filter((n) => n.section === section);
        if (items.length === 0) return null;
        return (
          <div key={section}>
            <div className="section-label">{section}</div>
            <div className="divide-y divide-white/[0.05]">
              {items.map(({ key, label, unit }) => (
                <div key={key} className="flex items-center justify-between py-2 text-xs">
                  <span className="text-zinc-300">{label}</span>
                  <span className="tabular font-semibold text-white">
                    {preciseAmount(nutrients[key] ?? 0)}
                    <span className="ml-0.5 font-normal text-zinc-500">{unit}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
