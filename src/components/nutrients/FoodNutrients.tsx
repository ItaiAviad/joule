import { TRACKABLE_NUTRIENTS } from '@/core/nutrientsCatalog';
import { preciseAmount } from '@/core/nutrition';
import { NUTRIENT_ROW, NutrientLine, NutrientSections } from './NutrientSections';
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
      renderRow={(nutrient) => (
        <div key={nutrient.key} className={NUTRIENT_ROW}>
          <NutrientLine nutrient={nutrient}>{preciseAmount(nutrients[nutrient.key] ?? 0, nutrient.unit)}</NutrientLine>
        </div>
      )}
    />
  );
}
