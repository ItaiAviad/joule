import { APP_CONFIG } from '@/config/app';
import { displayAmount, fitNumber } from '@/core/nutrition';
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
      {ITEMS.map(({ key, label }) => {
        const amount = displayAmount(nutrients[key]);
        const text = amount < 1000 ? String(amount) : fitNumber(amount);
        return (
        <div key={key} className={`${nutrientTint(key)} min-w-0 rounded-2xl px-1 pt-3 pb-2.5 text-center`}>
          <div
            className={`tabular leading-5 font-semibold whitespace-nowrap text-white ${
              text.length > 5 ? 'text-[0.9rem]' : 'text-[1.12rem]'
            }`}
          >
            {text}
            {key !== 'calories' && <span className="ml-px text-[0.72rem] font-normal text-zinc-400">g</span>}
          </div>
          <div
            className="mt-2 text-[0.72rem] leading-none font-semibold"
            style={{ color: APP_CONFIG.theme.accents[key] }}
          >
            {label}
          </div>
        </div>
        );
      })}
    </div>
  );
}
