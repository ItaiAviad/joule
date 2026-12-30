import type { FoodItem, FoodLogEntry, NutrientProfile, Recipe } from '@/types/nutrition';

export const EMPTY_NUTRIENTS: NutrientProfile = {
  calories: 0,
  protein: 0,
  carbs: 0,
  fat: 0,
  fiber: 0,
  sugar: 0,
  saturatedFat: 0,
  sodium: 0,
  potassium: 0,
  calcium: 0,
  iron: 0,
  vitaminC: 0,
  caffeine: 0,
};

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Scale a per-100g nutrient profile to a given gram weight */
export function scaleNutrients(per100g: NutrientProfile, grams: number): NutrientProfile {
  const factor = Math.max(0, grams) / 100;
  const scaleOpt = (v?: number) => (v !== undefined ? round1(v * factor) : undefined);

  return {
    calories: Math.round(per100g.calories * factor),
    protein: round1(per100g.protein * factor),
    carbs: round1(per100g.carbs * factor),
    fat: round1(per100g.fat * factor),
    fiber: round1(per100g.fiber * factor),
    sugar: scaleOpt(per100g.sugar),
    saturatedFat: scaleOpt(per100g.saturatedFat),
    sodium: scaleOpt(per100g.sodium),
    potassium: scaleOpt(per100g.potassium),
    calcium: scaleOpt(per100g.calcium),
    iron: scaleOpt(per100g.iron),
    vitaminC: scaleOpt(per100g.vitaminC),
    caffeine: scaleOpt(per100g.caffeine),
  };
}

/** Sum multiple NutrientProfiles */
export function sumNutrients(items: NutrientProfile[]): NutrientProfile {
  const total: NutrientProfile = { ...EMPTY_NUTRIENTS };
  for (const item of items) {
    total.calories += item.calories || 0;
    total.protein += item.protein || 0;
    total.carbs += item.carbs || 0;
    total.fat += item.fat || 0;
    total.fiber += item.fiber || 0;
    total.sugar = (total.sugar ?? 0) + (item.sugar ?? 0);
    total.saturatedFat = (total.saturatedFat ?? 0) + (item.saturatedFat ?? 0);
    total.sodium = (total.sodium ?? 0) + (item.sodium ?? 0);
    total.potassium = (total.potassium ?? 0) + (item.potassium ?? 0);
    total.calcium = (total.calcium ?? 0) + (item.calcium ?? 0);
    total.iron = (total.iron ?? 0) + (item.iron ?? 0);
    total.vitaminC = (total.vitaminC ?? 0) + (item.vitaminC ?? 0);
    total.caffeine = (total.caffeine ?? 0) + (item.caffeine ?? 0);
  }
  return {
    calories: Math.round(total.calories),
    protein: round1(total.protein),
    carbs: round1(total.carbs),
    fat: round1(total.fat),
    fiber: round1(total.fiber),
    sugar: round1(total.sugar ?? 0),
    saturatedFat: round1(total.saturatedFat ?? 0),
    sodium: Math.round(total.sodium ?? 0),
    potassium: Math.round(total.potassium ?? 0),
    calcium: Math.round(total.calcium ?? 0),
    iron: round1(total.iron ?? 0),
    vitaminC: round1(total.vitaminC ?? 0),
    caffeine: Math.round(total.caffeine ?? 0),
  };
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
  const totalGrams = recipe.cookedWeightGrams && recipe.cookedWeightGrams > 0
    ? recipe.cookedWeightGrams
    : rawGrams;
  const servings = Math.max(0.1, recipe.servingsCount || 1);
  const servingGrams = totalGrams > 0 ? round1(totalGrams / servings) : 100;

  const total = sumNutrients(ingredientTotals);
  const per100g = totalGrams > 0 ? scaleNutrients(total, 10000 / totalGrams) : { ...EMPTY_NUTRIENTS };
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
