import { SEED_FOODS } from '@/data/seedFoods';
import { findByBarcode, mergeFoodPools } from '@/core/foodDb';
import { fuzzyScore } from '@/core/fuzzySearch';
import { recipeToFoodItem } from '@/core/nutrition';
import type { FoodItem, Recipe } from '@/types/nutrition';

export interface LocalFoodLayers {
  customFoods: FoodItem[];
  recipes: Recipe[];
  cachedFoods: FoodItem[];
}

// The merged pool only changes when one of the three source arrays changes, so
// it is rebuilt once per store update instead of on every keystroke.
let poolCache: { layers: LocalFoodLayers; pool: FoodItem[] } | null = null;

/** Deduplicated local pool: custom foods > recipes > cached lookups / bundled seed. */
export function getLocalPool(layers: LocalFoodLayers): FoodItem[] {
  if (
    poolCache &&
    poolCache.layers.customFoods === layers.customFoods &&
    poolCache.layers.recipes === layers.recipes &&
    poolCache.layers.cachedFoods === layers.cachedFoods
  ) {
    return poolCache.pool;
  }
  const pool = mergeFoodPools({
    customFoods: layers.customFoods,
    recipeFoods: layers.recipes.map(recipeToFoodItem),
    cachedFoods: layers.cachedFoods,
    seedFoods: SEED_FOODS,
  });
  poolCache = { layers, pool };
  return pool;
}

export interface ScoredFood {
  item: FoodItem;
  score: number;
}

/** Fuzzy-score the local pool; unsorted so callers can blend in their own ranking signals. */
export function scoreLocalFoods(query: string, layers: LocalFoodLayers): ScoredFood[] {
  const q = query.trim();
  const pool = getLocalPool(layers);
  if (!q) return pool.map((item) => ({ item, score: 1 }));
  const out: ScoredFood[] = [];
  for (const item of pool) {
    const score = fuzzyScore(q, [item.name, item.nameHe, item.brand, item.barcode]);
    if (score > 0) out.push({ item, score });
  }
  return out;
}

export function searchLocalFoods(query: string, layers: LocalFoodLayers): FoodItem[] {
  const q = query.trim();
  if (!q) return getLocalPool(layers).slice(0, 25);
  return scoreLocalFoods(q, layers)
    .sort((a, b) => b.score - a.score)
    .slice(0, 30)
    .map((x) => x.item);
}

/** Local barcode hit using normalized GTIN comparison (UPC-A == EAN-13 with leading 0). */
export function findLocalBarcode(barcode: string, layers: LocalFoodLayers): FoodItem | null {
  return findByBarcode(barcode, getLocalPool(layers));
}
