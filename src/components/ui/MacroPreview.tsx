import { APP_CONFIG } from '@/config/app';
import { displayAmount } from '@/core/nutrition';
import type { NutrientProfile } from '@/types/nutrition';
import { nutrientTint } from './MacroTiles';

const ITEMS = [
  { key: 'calories', label: 'kcal' },
  { key: 'protein', label: 'Protein' },
  { key: 'carbs', label: 'Carbs' },
  { key: 'fat', label: 'Fat' },
] as const;

/** Calories and macros of one portion in a single line. Every other nutrient is in the Nutrients list. */
export function MacroPreview({ nutrients }: { nutrients: NutrientProfile }) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {ITEMS.map(({ key, label }) => (
        <div key={key} className={`${nutrientTint(key)} min-w-0 rounded-2xl px-1 pt-3 pb-2.5 text-center`}>
          <div className="tabular text-[1.12rem] leading-none font-semibold whitespace-nowrap text-white">
            {key === 'calories' ? nutrients.calories.toLocaleString() : displayAmount(nutrients[key])}
            {key !== 'calories' && <span className="ml-px text-[0.72rem] font-normal text-zinc-400">g</span>}
          </div>
          <div
            className="mt-2 text-[0.72rem] leading-none font-semibold"
            style={{ color: APP_CONFIG.theme.accents[key] }}
          >
            {label}
          </div>
        </div>
      ))}
    </div>
  );
}
