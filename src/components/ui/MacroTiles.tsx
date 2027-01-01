import { APP_CONFIG } from '@/config/app';
import { haptics } from '@/core/haptics';
import { CalorieSummary } from './CalorieSummary';
import { MacroBar } from './MacroBar';
import type { NutrientProfile } from '@/types/nutrition';

type MacroKey = 'protein' | 'carbs' | 'fat';

export interface MacroTile {
  key: keyof NutrientProfile;
  label: string;
  value: number;
  target?: number;
  color: string;
}

interface MacroTilesProps {
  calories: number;
  calorieTarget: number;
  tiles: MacroTile[];
  /** Opens `NutrientBreakdownSheet` with this */
  onSelect: (nutrient: keyof NutrientProfile) => void;
}

/** The standard Protein / Carbs / Fat tiles */
export function macroTiles(
  totals: Record<MacroKey, number>,
  targets: Record<MacroKey, number>
): MacroTile[] {
  const { accents } = APP_CONFIG.theme;
  return [
    { key: 'protein', label: 'Protein', value: totals.protein, target: targets.protein, color: accents.protein },
    { key: 'carbs', label: 'Carbs', value: totals.carbs, target: targets.carbs, color: accents.carbs },
    { key: 'fat', label: 'Fat', value: totals.fat, target: targets.fat, color: accents.fat },
  ];
}

const TINTS: Partial<Record<keyof NutrientProfile, string>> = {
  calories: 'glass-tile-sky',
  protein: 'glass-tile-coral',
  carbs: 'glass-tile-emerald',
  fat: 'glass-tile-amber',
};

/** Glossy tile class for a nutrient: its macro color, or violet for all others */
export const nutrientTint = (key: keyof NutrientProfile) => TINTS[key] ?? 'glass-tile-violet';

/** Tappable calories and macros for the day. */
export function MacroTiles({ calories, calorieTarget, tiles, onSelect }: MacroTilesProps) {
  const calorieColor = APP_CONFIG.theme.accents.calories;
  const select = (nutrient: keyof NutrientProfile) => {
    haptics.tap();
    onSelect(nutrient);
  };

  return (
    <div className="relative z-10 space-y-2">
      <button
        type="button"
        onClick={() => select('calories')}
        className={`${nutrientTint('calories')} block w-full rounded-2xl p-4 text-left active:scale-[0.99]`}
      >
        <CalorieSummary value={calories} target={calorieTarget} color={calorieColor} />
      </button>
      <div className="grid grid-cols-3 gap-2">
          {tiles.map(({ key, ...bar }) => (
            <button
              key={key}
              type="button"
              onClick={() => select(key)}
              className={`${nutrientTint(key)} min-w-0 rounded-2xl p-3 text-left active:scale-[0.98]`}
            >
              <MacroBar {...bar} />
            </button>
          ))}
        </div>
    </div>
  );
}
