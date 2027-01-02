import { TRACKABLE_NUTRIENTS } from '@/core/nutrientsCatalog';
import { preciseAmount } from '@/core/nutrition';
import { NutrientSections } from './NutrientSections';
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
    <NutrientSections
      nutrients={known}
      renderRow={({ key, label, unit }) => (
        <div key={key} className="flex items-center justify-between px-4 py-2 text-xs">
          <span className="text-zinc-300">{label}</span>
          <span className="tabular font-semibold text-white">
            {preciseAmount(nutrients[key] ?? 0, unit)}
            <span className="ml-0.5 font-normal text-zinc-500">{unit}</span>
          </span>
        </div>
      )}
    />
  );
}
