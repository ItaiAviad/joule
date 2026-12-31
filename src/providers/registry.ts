import { binatProvider } from './binatProvider';
import { openFoodFactsProvider } from './openFoodFacts';
import { usdaProvider } from './usdaProvider';
import { findLocalBarcode, searchLocalFoods } from './localProvider';
import { rankPredictedFoods } from '@/core/foodPrediction';
import { fuzzyScore } from '@/core/fuzzySearch';
import type { FoodItem, FoodLogEntry, Recipe } from '@/types/nutrition';

export interface LocalSearchContext {
  customFoods: FoodItem[];
  recipes: Recipe[];
  cachedFoods: FoodItem[];
}

// In-memory LRU query cache for instant repeat / backspace searches (10-min TTL)
const REMOTE_CACHE_MAX = 80;
const REMOTE_CACHE_TTL_MS = 10 * 60 * 1000;
const remoteCache = new Map<string, { at: number; items: FoodItem[] }>();

function getCachedRemote(key: string): FoodItem[] | null {
  const hit = remoteCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > REMOTE_CACHE_TTL_MS) {
    remoteCache.delete(key);
    return null;
  }
  return hit.items;
}

function setCachedRemote(key: string, items: FoodItem[]) {
  if (remoteCache.size >= REMOTE_CACHE_MAX) {
    const oldest = remoteCache.keys().next().value;
    if (oldest) remoteCache.delete(oldest);
  }
  remoteCache.set(key, { at: Date.now(), items });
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

function rankRemoteResults(query: string, items: FoodItem[]): FoodItem[] {
  const sourceBonus = (item: FoodItem): number => {
    if (item.source === 'usda' && (!item.brand || item.brand === 'USDA')) return 14;
    if (item.source === 'binat') return 10;
    return 0;
  };
  return dedupeFoods(items).sort((a, b) => {
    const sa = fuzzyScore(query, [a.name, a.nameHe, a.brand, a.barcode]) + sourceBonus(a);
    const sb = fuzzyScore(query, [b.name, b.nameHe, b.brand, b.barcode]) + sourceBonus(b);
    return sb - sa;
  });
}

/** Instant synchronous fuzzy local search (custom foods, recipes, cached foods, offline seed) */
export function searchLocalInstant(query: string, ctx: LocalSearchContext): FoodItem[] {
  return searchLocalFoods(query, ctx);
}

/**
 * Remote fan-out search across Open Food Facts (Global + IL/EU), USDA (US), and Israel MOH BINAT.
 * Supports progressive `onPartial` callbacks so fastest providers render immediately without waiting on slow ones.
 */
export async function searchRemoteFoods(
  query: string,
  signal?: AbortSignal,
  onPartial?: (items: FoodItem[]) => void
): Promise<FoodItem[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const cacheKey = q.toLowerCase();
  const cached = getCachedRemote(cacheKey);
  if (cached) {
    onPartial?.(cached);
    return cached;
  }

  const collected: FoodItem[] = [];
  const emit = (batch: FoodItem[]) => {
    if (signal?.aborted || batch.length === 0) return;
    collected.push(...batch);
    onPartial?.(rankRemoteResults(q, collected));
  };

  await Promise.allSettled([
    openFoodFactsProvider.search(q, signal).then(emit),
    usdaProvider.search(q, signal).then(emit),
    binatProvider.search(q, signal).then(emit),
  ]);

  if (signal?.aborted) return [];
  const finalRanked = rankRemoteResults(q, collected);
  if (finalRanked.length > 0) {
    setCachedRemote(cacheKey, finalRanked);
  }
  return finalRanked;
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

function logEntryToFoodItem(entry: FoodLogEntry, byId: Map<string, FoodItem>): FoodItem {
  const existing = byId.get(entry.foodId);
  if (existing) return existing;
  const g = Math.max(1, entry.grams);
  const scale = 100 / g;
  return {
    id: entry.foodId,
    name: entry.foodName,
    nameHe: entry.foodNameHe,
    brand: entry.brand,
    barcode: entry.barcode,
    source: entry.source,
    per100g: {
      calories: Math.round(entry.nutrients.calories * scale),
      protein: Math.round(entry.nutrients.protein * scale * 10) / 10,
      carbs: Math.round(entry.nutrients.carbs * scale * 10) / 10,
      fat: Math.round(entry.nutrients.fat * scale * 10) / 10,
      fiber: Math.round(entry.nutrients.fiber * scale * 10) / 10,
    },
    servings: [
      {
        id: 'last',
        label: entry.servingLabel,
        grams: entry.grams / Math.max(0.1, entry.quantity),
        isDefault: true,
      },
      { id: '100g', label: '100g', grams: 100 },
    ],
    updatedAt: entry.createdAt,
  };
}

/**
 * Derive recent foods + smart recency-weighted (and optional time-of-day) predicted frequent foods.
 * Both return unified `FoodItem[]` so Recent, Frequent, and Staples render with identical UX.
 */
export function getRecentAndFrequentFoods(
  foodLogs: FoodLogEntry[],
  ctx: LocalSearchContext,
  opts?: { targetHour?: number; useTimeOfDay?: boolean }
): { recent: FoodItem[]; frequent: FoodItem[] } {
  const localPool = searchLocalFoods('', ctx);
  const byId = new Map(localPool.map((f) => [f.id, f]));

  const seenRecent = new Set<string>();
  const recent: FoodItem[] = [];
  const sorted = [...foodLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  for (const log of sorted) {
    if (log.source === 'quick') continue;
    if (!seenRecent.has(log.foodId) && recent.length < 10) {
      seenRecent.add(log.foodId);
      recent.push(logEntryToFoodItem(log, byId));
    }
  }

  const ranked = rankPredictedFoods(foodLogs, {
    targetHour: opts?.targetHour ?? new Date().getHours(),
    useTimeOfDay: opts?.useTimeOfDay ?? true,
  });

  const frequent = ranked
    .slice(0, 10)
    .map((r) => logEntryToFoodItem(r.lastEntry, byId));

  return { recent, frequent };
}
