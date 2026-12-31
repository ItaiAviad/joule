import { APP_CONFIG } from '@/config/app';
import { haptics } from '@/core/haptics';
import { CalorieSummary } from './CalorieSummary';
import { MacroBar } from './MacroBar';
import type { SelectedNutrientInfo } from '@/components/dashboard/NutrientBreakdownSheet';
import type { NutrientProfile } from '@/types/nutrition';

type MacroKey = 'protein' | 'carbs' | 'fat';

export interface MacroTile {
  key: keyof NutrientProfile;
  label: string;
  value: number;
  target?: number;
  unit?: string;
  color: string;
}

interface MacroTilesProps {
  calories: number;
  calorieTarget: number;
  tiles: MacroTile[];
  /** Every page opens `NutrientBreakdownSheet` with this */
  onSelect: (nutrient: SelectedNutrientInfo) => void;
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

// Four tiles in one row are too narrow for "130/245g", so they wrap to two rows
const COLUMNS = ['', 'grid-cols-1', 'grid-cols-2', 'grid-cols-3', 'grid-cols-2'];

/** Tappable calories and macros for the day: the same block on Home, Log and Nutrition. */
export function MacroTiles({ calories, calorieTarget, tiles, onSelect }: MacroTilesProps) {
  const calorieColor = APP_CONFIG.theme.accents.calories;
  const select = (nutrient: SelectedNutrientInfo) => {
    haptics.tap();
    onSelect(nutrient);
  };

  return (
    <div data-day-tiles className="relative z-10 space-y-2">
      <button
        type="button"
        onClick={() =>
          select({ key: 'calories', label: 'Calories', unit: 'kcal', color: calorieColor, target: calorieTarget })
        }
        className={`${nutrientTint('calories')} block w-full rounded-2xl p-4 text-left active:scale-[0.99]`}
      >
        <CalorieSummary value={calories} target={calorieTarget} color={calorieColor} />
      </button>
      {tiles.length > 0 && (
        <div className={`grid gap-2 ${COLUMNS[tiles.length] ?? 'grid-cols-3'}`}>
          {tiles.map(({ key, ...bar }) => (
            <button
              key={key}
              type="button"
              onClick={() =>
                select({ key, label: bar.label, unit: bar.unit ?? 'g', color: bar.color, target: bar.target })
              }
              className={`${nutrientTint(key)} min-w-0 rounded-2xl p-3 text-left active:scale-[0.98]`}
            >
              <MacroBar {...bar} stacked />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
