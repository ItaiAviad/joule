import { APP_CONFIG } from '@/config/app';
import { NUTRIENT_META_BY_KEY } from '@/core/nutrientsCatalog';
import type { NutrientProfile } from '@/types/nutrition';

const { accents } = APP_CONFIG.theme;
const MAIN = {
  calories: { label: 'Calories', unit: 'kcal', color: accents.calories },
  protein: { label: 'Protein', unit: 'g', color: accents.protein },
  carbs: { label: 'Carbs', unit: 'g', color: accents.carbs },
  fat: { label: 'Fat', unit: 'g', color: accents.fat },
};

/** Name, unit and color of any nutrient, calories and macros included */
export function nutrientInfo(key: keyof NutrientProfile): { label: string; unit: string; color: string } {
  if (key === 'calories' || key === 'protein' || key === 'carbs' || key === 'fat') return MAIN[key];
  const { label, unit } = NUTRIENT_META_BY_KEY[key];
  return { label, unit, color: accents.fiber };
}
