import type { FoodItem, FoodLogEntry, NutrientProfile, Recipe } from '@/types/nutrition';

const OPTIONAL_MICRO_KEYS = [
  'sugar',
  'addedSugar',
  'saturatedFat',
  'monounsaturatedFat',
  'polyunsaturatedFat',
  'transFat',
  'cholesterol',
  'sodium',
  'potassium',
  'calcium',
  'iron',
  'magnesium',
  'zinc',
  'vitaminD',
  'vitaminC',
  'vitaminA',
  'vitaminB12',
  'folate',
  'caffeine',
  'alcohol',
] as const;

type OptionalMicroKey = (typeof OPTIONAL_MICRO_KEYS)[number];

export const EMPTY_NUTRIENTS: NutrientProfile = {
  calories: 0,
  protein: 0,
  carbs: 0,
  fat: 0,
  fiber: 0,
  sugar: 0,
  addedSugar: 0,
  saturatedFat: 0,
  monounsaturatedFat: 0,
  polyunsaturatedFat: 0,
  transFat: 0,
  cholesterol: 0,
  sodium: 0,
  potassium: 0,
  calcium: 0,
  iron: 0,
  magnesium: 0,
  zinc: 0,
  vitaminD: 0,
  vitaminC: 0,
  vitaminA: 0,
  vitaminB12: 0,
  folate: 0,
  caffeine: 0,
  alcohol: 0,
};

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Amount of one food, to compare with its package: that has a decimal for grams, and for few milligrams */
export const preciseAmount = (value: number, unit: string): string =>
  value >= (unit === 'g' ? 99.95 : 9.95) ? Math.round(value).toLocaleString() : String(round1(value));

/** Amount of a day: a decimal says something only in a small number, such as 2.4 mcg of B12 */
export const totalAmount = (value: number): string =>
  value >= 9.95 ? Math.round(value).toLocaleString() : String(round1(value));

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
/** A whole number that always fits its tile: "12,345", then "123.5K" */
export const fitNumber = (n: number): string =>
  Math.abs(n) < 100_000 ? Math.round(n).toLocaleString() : compact.format(n);

const compactCell = new Intl.NumberFormat('en', { notation: 'compact' });
/** A whole number of at most 4 letters for a narrow cell: "999", then "1.2K", "536K" */
export const cellNumber = (n: number): string => {
  const whole = Math.round(n);
  return Math.abs(whole) < 1000 ? String(whole) : compactCell.format(whole);
};

/** Display value for logged amounts: whole numbers, except below 1 where 0.4 must not read as 0 */
export function displayAmount(n: number): number {
  return Math.abs(n) < 1 ? round1(n) : Math.round(n);
}

/** Scale a per-100g nutrient profile to a given gram weight */
export function scaleNutrients(per100g: NutrientProfile, grams: number): NutrientProfile {
  const factor = Math.max(0, grams) / 100;
  const out: NutrientProfile = {
    calories: Math.round(per100g.calories * factor),
    protein: round1(per100g.protein * factor),
    carbs: round1(per100g.carbs * factor),
    fat: round1(per100g.fat * factor),
    fiber: round1(per100g.fiber * factor),
  };

  for (const key of OPTIONAL_MICRO_KEYS) {
    const val = per100g[key];
    if (val !== undefined) {
      out[key] = round1(val * factor);
    }
  }
  return out;
}

const WHOLE_NUMBER_KEYS = new Set<OptionalMicroKey>([
  'cholesterol',
  'sodium',
  'potassium',
  'calcium',
  'magnesium',
  'vitaminA',
  'folate',
  'caffeine',
]);

/** Sum multiple NutrientProfiles */
export function sumNutrients(items: NutrientProfile[]): NutrientProfile {
  const total: NutrientProfile = { ...EMPTY_NUTRIENTS };
  for (const item of items) {
    total.calories += item.calories || 0;
    total.protein += item.protein || 0;
    total.carbs += item.carbs || 0;
    total.fat += item.fat || 0;
    total.fiber += item.fiber || 0;
    for (const key of OPTIONAL_MICRO_KEYS) {
      total[key] = (total[key] ?? 0) + (item[key] ?? 0);
    }
  }

  const out: NutrientProfile = {
    calories: Math.round(total.calories),
    protein: round1(total.protein),
    carbs: round1(total.carbs),
    fat: round1(total.fat),
    fiber: round1(total.fiber),
  };
  for (const key of OPTIONAL_MICRO_KEYS) {
    const v = total[key] ?? 0;
    out[key] = WHOLE_NUMBER_KEYS.has(key) ? Math.round(v) : round1(v);
  }
  return out;
}

/** Compute total daily nutrients from log entries */
export function sumLogEntries(entries: FoodLogEntry[]): NutrientProfile {
  return sumNutrients(entries.map((e) => e.nutrients));
}

/** Compute total raw weight, per-100g, and per-serving nutrients for a Recipe */
export function computeRecipeNutrition(recipe: Recipe): {
  totalGrams: number;
  servingGrams: number;
  total: NutrientProfile;
  perServing: NutrientProfile;
  per100g: NutrientProfile;
} {
  const ingredientTotals = recipe.ingredients.map((ing) =>
    scaleNutrients(ing.per100g, ing.grams)
  );
  const rawGrams = recipe.ingredients.reduce((acc, ing) => acc + Math.max(0, ing.grams), 0);
  const totalGrams =
    recipe.cookedWeightGrams && recipe.cookedWeightGrams > 0
      ? recipe.cookedWeightGrams
      : rawGrams;
  const servings = Math.max(0.1, recipe.servingsCount || 1);
  const servingGrams = totalGrams > 0 ? round1(totalGrams / servings) : 100;

  const total = sumNutrients(ingredientTotals);
  const per100g =
    totalGrams > 0 ? scaleNutrients(total, 10000 / totalGrams) : { ...EMPTY_NUTRIENTS };
  const perServing = scaleNutrients(total, 100 / servings);

  return { totalGrams: round1(totalGrams), servingGrams, total, perServing, per100g };
}

/** Convert a Recipe into a loggable FoodItem */
export function recipeToFoodItem(recipe: Recipe): FoodItem {
  const { servingGrams, per100g } = computeRecipeNutrition(recipe);
  return {
    id: `recipe:${recipe.id}`,
    name: recipe.name,
    nameHe: recipe.nameHe,
    brand: 'Recipe',
    source: 'recipe',
    per100g,
    servings: [
      { id: 'serving', label: '1 serving', grams: servingGrams, isDefault: true },
      { id: '100g', label: '100g', grams: 100 },
    ],
    isRecipe: true,
    updatedAt: recipe.updatedAt,
  };
}

/** Estimate calories from macros (4 / 4 / 9 rule) */
export function estimateCaloriesFromMacros(protein: number, carbs: number, fat: number): number {
  return Math.round(protein * 4 + carbs * 4 + fat * 9);
}

/** The foods of one day as the Log shows them */
export const logsOfDay = (logs: readonly FoodLogEntry[], date: string): FoodLogEntry[] =>
  logs
    .filter((l) => l.date === date)
    .sort(
      (a, b) =>
        a.hour - b.hour ||
        a.minute - b.minute ||
        // Newest first; a fixed order puts a food back in its own place after Undo
        b.createdAt.localeCompare(a.createdAt) ||
        a.id.localeCompare(b.id)
    );

export function groupByHour(logs: readonly FoodLogEntry[]): Map<number, FoodLogEntry[]> {
  const hours = new Map<number, FoodLogEntry[]>();
  for (const entry of logs) hours.set(entry.hour, [...(hours.get(entry.hour) ?? []), entry]);
  return hours;
}

/** Selects all of `entries`, or takes them off when all are selected */
export function toggleSelected(selected: ReadonlySet<string>, entries: readonly FoodLogEntry[]): Set<string> {
  const next = new Set(selected);
  const allIn = entries.every((e) => next.has(e.id));
  for (const e of entries) if (allIn) next.delete(e.id); else next.add(e.id);
  return next;
}
