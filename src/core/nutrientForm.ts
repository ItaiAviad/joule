import type { NutrientProfile } from '@/types/nutrition';
import { estimateCaloriesFromMacros } from './nutrition';
import { TRACKABLE_NUTRIENTS } from './nutrientsCatalog';

export type NutrientKey = keyof NutrientProfile;
/** A nutrient profile as it is typed: every nutrient has a field, an empty one is not known */
export type NutrientValues = Record<NutrientKey, string>;

const OTHER_KEYS = TRACKABLE_NUTRIENTS.map((n) => n.key);
const ALL_KEYS: NutrientKey[] = ['calories', 'protein', 'carbs', 'fat', ...OTHER_KEYS];

export const EMPTY_VALUES = Object.fromEntries(ALL_KEYS.map((k) => [k, ''])) as NutrientValues;

export function valuesOf(profile: NutrientProfile): NutrientValues {
  const values = { ...EMPTY_VALUES };
  for (const key of ALL_KEYS) {
    const value = profile[key];
    // Every profile has a number for fiber, also when nobody knows it
    if (value !== undefined && !(key === 'fiber' && value === 0)) values[key] = String(value);
  }
  return values;
}

const numberOf = (text: string) => Number(text) || 0;

/** What the macros give; it stands in for calories that are not typed */
export const typedEnergy = (v: NutrientValues): number =>
  estimateCaloriesFromMacros(numberOf(v.protein), numberOf(v.carbs), numberOf(v.fat));

/** The profile of the typed values times `factor`, such as from one serving to 100 g */
export function profileOf(values: NutrientValues, factor = 1): NutrientProfile {
  const round = (key: NutrientKey, steps: number) => Math.round(numberOf(values[key]) * factor * steps) / steps;
  const profile: NutrientProfile = {
    calories: Math.round((values.calories.trim() ? numberOf(values.calories) : typedEnergy(values)) * factor),
    protein: round('protein', 10),
    carbs: round('carbs', 10),
    fat: round('fat', 10),
    fiber: 0,
  };
  // Two decimals: 0.24 mcg of B12 is a tenth of a day
  for (const key of OTHER_KEYS) if (values[key].trim()) profile[key] = round(key, 100);
  return profile;
}
