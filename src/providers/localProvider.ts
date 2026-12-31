import { SEED_FOODS } from '@/data/seedFoods';
import { fuzzyScore } from '@/core/fuzzySearch';
import { recipeToFoodItem } from '@/core/nutrition';
import type { FoodItem, Recipe } from '@/types/nutrition';

export function searchLocalFoods(
  query: string,
  opts: { customFoods: FoodItem[]; recipes: Recipe[]; cachedFoods: FoodItem[] }
): FoodItem[] {
  const q = query.trim();
  const recipeFoods = opts.recipes.map(recipeToFoodItem);
  const pool: FoodItem[] = [
    ...opts.customFoods,
    ...recipeFoods,
    ...opts.cachedFoods,
    ...SEED_FOODS,
  ];

  // Deduplicate by id or barcode
  const seen = new Set<string>();
  const unique: FoodItem[] = [];
  for (const item of pool) {
    const key = item.barcode ? `bc:${item.barcode}` : item.id;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }

  if (!q) return unique.slice(0, 25);

  return unique
    .map((item) => ({
      item,
      score: fuzzyScore(q, [item.name, item.nameHe, item.brand, item.barcode]),
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 30)
    .map((x) => x.item);
}

export function findLocalBarcode(
  barcode: string,
  opts: { customFoods: FoodItem[]; cachedFoods: FoodItem[] }
): FoodItem | null {
  const clean = barcode.trim();
  if (!clean) return null;
  const pool = [...opts.customFoods, ...opts.cachedFoods, ...SEED_FOODS];
  return pool.find((f) => f.barcode === clean) ?? null;
}
