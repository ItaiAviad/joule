import { binatProvider } from './binatProvider';
import { openFoodFactsProvider } from './openFoodFacts';
import { usdaProvider } from './usdaProvider';
import { findLocalBarcode, searchLocalFoods } from './localProvider';
import type { FoodItem, FoodLogEntry, Recipe } from '@/types/nutrition';

export interface LocalSearchContext {
  customFoods: FoodItem[];
  recipes: Recipe[];
  cachedFoods: FoodItem[];
}

/** Deduplicate foods preferring local/custom/recipe entries over remote duplicates */
function dedupeFoods(items: FoodItem[]): FoodItem[] {
  const seen = new Set<string>();
  const out: FoodItem[] = [];
  for (const item of items) {
    const key = item.barcode ? `bc:${item.barcode}` : item.id;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

/** Instant synchronous local search (custom foods, recipes, cached foods, offline seed) */
export function searchLocalInstant(query: string, ctx: LocalSearchContext): FoodItem[] {
  return searchLocalFoods(query, ctx);
}

/** Remote fan-out search across Israel MOH BINAT, Open Food Facts (IL/EU/Global), and USDA (US) */
export async function searchRemoteFoods(
  query: string,
  signal?: AbortSignal
): Promise<FoodItem[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const [binatRes, offRes, usdaRes] = await Promise.allSettled([
    binatProvider.search(q, signal),
    openFoodFactsProvider.search(q, signal),
    usdaProvider.search(q, signal),
  ]);

  const combined: FoodItem[] = [];
  if (binatRes.status === 'fulfilled') combined.push(...binatRes.value);
  if (offRes.status === 'fulfilled') combined.push(...offRes.value);
  if (usdaRes.status === 'fulfilled') combined.push(...usdaRes.value);
  return dedupeFoods(combined);
}

/** Barcode lookup: local cache first -> Open Food Facts IL (729...) -> Global */
export async function lookupBarcodeUnified(
  barcode: string,
  ctx: LocalSearchContext,
  signal?: AbortSignal
): Promise<FoodItem | null> {
  const local = findLocalBarcode(barcode, ctx);
  if (local) return local;
  return openFoodFactsProvider.lookupBarcode?.(barcode, signal) ?? null;
}

/** Derive top recent & frequent foods from log history for 1-tap quick-repeat */
export function getRecentAndFrequentFoods(
  foodLogs: FoodLogEntry[],
  ctx: LocalSearchContext
): { recent: FoodLogEntry[]; frequent: FoodItem[] } {
  // Most recent unique food entries (keeping last logged serving/grams for 1-tap repeat)
  const seenRecent = new Set<string>();
  const recent: FoodLogEntry[] = [];
  const counts = new Map<string, { count: number; lastEntry: FoodLogEntry }>();

  const sorted = [...foodLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const log of sorted) {
    if (log.source === 'quick') continue;
    if (!seenRecent.has(log.foodId) && recent.length < 12) {
      seenRecent.add(log.foodId);
      recent.push(log);
    }
    const prev = counts.get(log.foodId);
    counts.set(log.foodId, {
      count: (prev?.count ?? 0) + 1,
      lastEntry: prev?.lastEntry ?? log,
    });
  }

  // Build frequent FoodItems from local pool or synthesize from last log
  const localPool = searchLocalFoods('', ctx);
  const byId = new Map(localPool.map((f) => [f.id, f]));

  const frequent = Array.from(counts.entries())
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 10)
    .map(([foodId, meta]): FoodItem => {
      const existing = byId.get(foodId);
      if (existing) return existing;
      const g = Math.max(1, meta.lastEntry.grams);
      const scale = 100 / g;
      return {
        id: foodId,
        name: meta.lastEntry.foodName,
        nameHe: meta.lastEntry.foodNameHe,
        brand: meta.lastEntry.brand,
        barcode: meta.lastEntry.barcode,
        source: meta.lastEntry.source,
        per100g: {
          calories: Math.round(meta.lastEntry.nutrients.calories * scale),
          protein: Math.round(meta.lastEntry.nutrients.protein * scale * 10) / 10,
          carbs: Math.round(meta.lastEntry.nutrients.carbs * scale * 10) / 10,
          fat: Math.round(meta.lastEntry.nutrients.fat * scale * 10) / 10,
          fiber: Math.round(meta.lastEntry.nutrients.fiber * scale * 10) / 10,
        },
        servings: [
          {
            id: 'last',
            label: meta.lastEntry.servingLabel,
            grams: meta.lastEntry.grams / Math.max(0.1, meta.lastEntry.quantity),
            isDefault: true,
          },
          { id: '100g', label: '100g', grams: 100 },
        ],
        updatedAt: meta.lastEntry.createdAt,
      };
    });

  return { recent, frequent };
}
