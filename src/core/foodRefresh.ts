/**
 * Scanned foods stay on the phone for years, while the sources get better. A later lookup adds what
 * was missing. It never changes a value that the user has seen and that makes sense.
 */
import type { FoodItem, NutrientProfile } from '../types/nutrition';
import { assessProfile, profilesAgree } from './foodCredibility';

const RECHECK_MS = 90 * 86_400_000;
/** Below it the energy and the macros contradict each other */
const WRONG_SCORE = 0.5;

const REMOTE = new Set(['off', 'usda', 'binat', 'il-proxy']);

/** Foods that came from a source by their barcode, and were not checked for a while. */
export const dueForCheck = (foods: FoodItem[], now: number): FoodItem[] =>
  foods.filter(
    (f) =>
      f.barcode &&
      !f.userEdited &&
      !f.isCustom &&
      REMOTE.has(f.origin ?? f.source) &&
      !(f.checkedAt && now - Date.parse(f.checkedAt) < RECHECK_MS)
  );

/** A part cannot be more than the whole that the user already sees */
const WHOLE: Partial<Record<keyof NutrientProfile, 'carbs' | 'fat'>> = {
  sugar: 'carbs',
  addedSugar: 'carbs',
  saturatedFat: 'fat',
  monounsaturatedFat: 'fat',
  polyunsaturatedFat: 'fat',
  transFat: 'fat',
};

function addMissing(seen: NutrientProfile, fresh: NutrientProfile): NutrientProfile {
  const all = { ...seen };
  for (const [key, value] of Object.entries(fresh) as [keyof NutrientProfile, number | undefined][]) {
    // Every food has a fiber value: zero also stands for "not listed"
    const missing = seen[key] === undefined || (key === 'fiber' && seen.fiber === 0);
    const whole = WHOLE[key];
    if (missing && value !== undefined && !(whole && value > seen[whole])) all[key] = value;
  }
  return all;
}

/** The food after a new lookup. `fresh` is null when nothing certain was found. */
export function afterCheck(food: FoodItem, fresh: FoodItem | null, checkedAt: string): FoodItem {
  const checked = { ...food, checkedAt };
  if (!fresh) return checked;
  const { protein, carbs, fat } = food.per100g;
  const same = profilesAgree(food.per100g, fresh.per100g);
  const wrong = protein + carbs + fat === 0 || assessProfile(food.per100g).score < WRONG_SCORE;
  if (!same && !wrong) return checked;
  const serving = food.servings.every((s) => s.grams === 100) && fresh.servings.find((s) => s.id === 'serving');
  return {
    ...checked,
    per100g: same ? addMissing(food.per100g, fresh.per100g) : fresh.per100g,
    nameHe: food.nameHe ?? (fresh.nameHe === food.name ? undefined : fresh.nameHe),
    brand: food.brand ?? fresh.brand,
    servings: serving ? [...food.servings, { ...serving, isDefault: undefined }] : food.servings,
  };
}
