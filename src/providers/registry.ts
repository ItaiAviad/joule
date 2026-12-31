import { binatProvider } from './binatProvider';
import { ilProxyProvider } from './ilProxyProvider';
import { openFoodFactsProvider } from './openFoodFacts';
import { usdaProvider } from './usdaProvider';
import { ProviderUnreachableError } from './net';
import { findLocalBarcode, getLocalPool, scoreLocalFoods, searchLocalFoods } from './localProvider';
import { barcodeKey, cleanBarcode } from '@/core/barcode';
import { dedupeFoods } from '@/core/foodDb';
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

const HEBREW_RE = /[\u0590-\u05FF]/;
const GENERIC_BRANDS = new Set(['', 'usda', 'binat (israel moh)']);

/** A generic / reference food (USDA, BINAT, unbranded staple) rather than a packaged product. */
function isGenericFood(item: FoodItem): boolean {
  return GENERIC_BRANDS.has((item.brand ?? '').trim().toLowerCase()) && !item.barcode;
}

/**
 * Ranking signals layered on top of the text match so the best *kind* of
 * result wins between equally good name matches:
 * - the user's own foods and foods they have logged come first,
 * - a generic query ("olive oil") prefers generic reference foods (USDA, BINAT,
 *   staples) from any region over long branded product names,
 * - Hebrew queries lean towards Israeli sources; Latin queries do not.
 */
const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .split(/[\s\-_,./()]+/)
    .filter(Boolean)
    .map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));

/**
 * How directly a food *is* the thing searched for, versus merely mentioning it.
 * "Oil, olive, extra virgin" and "Olive Oil" lead with the query words (in any
 * order, covering USDA's inverted naming) and are boosted; "Lamb, fried in
 * olive oil" only contains the query as an ingredient and is demoted.
 */
export function nameAffinity(query: string, name: string): number {
  const tokens = wordsOf(query);
  if (tokens.length === 0) return 0;
  const words = wordsOf(name);
  const head = new Set(words.slice(0, tokens.length));
  if (tokens.every((t) => head.has(t))) return 28;

  const lower = name.toLowerCase();
  const phrase = query.toLowerCase().trim();
  const at = lower.indexOf(phrase);
  if (at > 0 && /\b(in|with|w\/|and|&|on|contains?)\s+(\w+\s+)?$/.test(lower.slice(0, at))) {
    return -24;
  }
  // Short names made of the query plus a qualifier ("Extra Virgin Olive Oil")
  if (words.length <= tokens.length + 2 && tokens.every((t) => words.includes(t))) return 18;
  return 0;
}

function rankBonus(
  item: FoodItem,
  query: string,
  hebrewQuery: boolean,
  loggedIds?: Set<string>
): number {
  let affinity = nameAffinity(query, item.name);
  if (item.nameHe && hebrewQuery) affinity = Math.max(affinity, nameAffinity(query, item.nameHe));
  let bonus = affinity;
  // A generic reference food that *is* the query outranks any branded product of the same name
  if (affinity > 0 && isGenericFood(item)) bonus += 54;
  if (item.isCustom || item.isRecipe || item.source === 'custom' || item.source === 'recipe') {
    bonus += 24;
  }
  if (loggedIds?.has(item.id)) bonus += 18;
  // Generic reference foods beat branded products; BINAT (Israeli) entries get the
  // full generic boost only for Hebrew queries so they don't crowd out global results.
  const liveBinat = item.source === 'binat' && !item.id.startsWith('seed:');
  if (isGenericFood(item)) bonus += liveBinat && !hebrewQuery ? 6 : 16;
  if (item.source === 'usda' && !hebrewQuery) bonus += 4;
  if (item.source === 'binat' && hebrewQuery) bonus += 8;
  if (item.per100g.calories === 0 && item.per100g.protein === 0) bonus -= 12;
  return bonus;
}

function scoreRemote(query: string, item: FoodItem): number {
  return fuzzyScore(query, [item.name, item.nameHe, item.brand, item.barcode]);
}

function rankRemoteResults(query: string, items: FoodItem[]): FoodItem[] {
  const hebrew = HEBREW_RE.test(query);
  // Community databases hold many identical entries ("Olive oil" x12): keep one per name + brand
  const seenNames = new Set<string>();
  const unique = dedupeFoods(items).filter((item) => {
    const key = `${item.name.trim().toLowerCase()}|${(item.brand ?? '').trim().toLowerCase()}`;
    if (seenNames.has(key)) return false;
    seenNames.add(key);
    return true;
  });
  return unique
    .map((item) => ({ item, score: scoreRemote(query, item) + rankBonus(item, query, hebrew) }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.item);
}

/** Instant synchronous fuzzy local search (custom foods, recipes, cached foods, offline seed) */
export function searchLocalInstant(query: string, ctx: LocalSearchContext): FoodItem[] {
  return searchLocalFoods(query, ctx);
}

/**
 * One ranked list from local + remote results. Local and remote entries
 * compete on the same score (text match + rank bonus) instead of local always
 * being listed first, so strong global matches are not buried under weak
 * local ones. Local records win ties and duplicates.
 */
export function rankSearchResults(
  query: string,
  ctx: LocalSearchContext,
  remote: FoodItem[],
  loggedIds?: Set<string>
): FoodItem[] {
  const q = query.trim();
  if (!q) return searchLocalFoods('', ctx);
  const hebrew = HEBREW_RE.test(q);

  const scored = scoreLocalFoods(q, ctx).map(({ item, score }) => ({
    item,
    // Small edge for vetted, instantly available local data
    score: score + rankBonus(item, q, hebrew, loggedIds) + 3,
  }));
  const localIds = new Set(scored.map((x) => x.item.id));
  const localBarcodes = new Set(
    scored.map((x) => barcodeKey(x.item.barcode)).filter((k) => k !== '')
  );
  // Anything already in the local pool (even if it did not match) shadows its remote twin
  const pool = getLocalPool(ctx);
  const poolIds = new Set(pool.map((f) => f.id));

  for (const item of dedupeFoods(remote)) {
    const bc = barcodeKey(item.barcode);
    if (localIds.has(item.id) || poolIds.has(item.id) || (bc && localBarcodes.has(bc))) continue;
    const text = scoreRemote(q, item);
    if (text <= 0) continue;
    scored.push({ item, score: text + rankBonus(item, q, hebrew, loggedIds) });
  }

  // Identically named products from different brands would otherwise fill the first
  // screen; keep the best two per name near the top and push the rest down.
  const nameCounts = new Map<string, number>();
  const ranked = scored.sort((a, b) => b.score - a.score);
  const lead: FoodItem[] = [];
  const tail: FoodItem[] = [];
  for (const { item } of ranked) {
    const key = item.name.trim().toLowerCase();
    const seen = nameCounts.get(key) ?? 0;
    nameCounts.set(key, seen + 1);
    (seen < 2 || item.isCustom || item.isRecipe ? lead : tail).push(item);
  }
  return [...lead, ...tail].slice(0, 60);
}

/**
 * Remote fan-out search across Open Food Facts (Global + IL/EU), USDA (US), and Israel MOH BINAT.
 * Supports progressive `onPartial` callbacks so fastest providers render immediately without waiting on slow ones.
 * Every provider has its own time budget, so the slowest one bounds the spinner.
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

export type BarcodeLookupStatus =
  | 'found'       // usable food, ready to log
  | 'incomplete'  // product known (name/brand) but without nutrition values
  | 'not_found'   // every reachable source answered "unknown"
  | 'offline'     // not found locally and no remote source could be reached
  | 'invalid';    // not a barcode

export interface BarcodeLookupResult {
  status: BarcodeLookupStatus;
  barcode: string;
  food?: FoodItem;
  /** Which layer resolved the code */
  via?: 'local' | 'off' | 'il-proxy' | 'usda';
}

// Definitive misses are remembered briefly so re-scanning the same unknown
// product does not hit the network again; in-flight lookups are shared so a
// scanner firing twice for one code triggers a single request chain.
const NEGATIVE_TTL_MS = 5 * 60 * 1000;
const negativeCache = new Map<string, number>();
const inflight = new Map<string, Promise<BarcodeLookupResult>>();

/** Forget a remembered miss (e.g. after the user binds the barcode to a new food). */
export function clearBarcodeMiss(barcode: string): void {
  negativeCache.delete(barcodeKey(barcode));
}

async function lookupRemote(code: string, signal?: AbortSignal): Promise<BarcodeLookupResult> {
  let unreachable = 0;
  let attempted = 0;
  let partial: FoodItem | undefined;

  const attempt = async (
    via: NonNullable<BarcodeLookupResult['via']>,
    run: () => Promise<FoodItem | null> | undefined
  ): Promise<BarcodeLookupResult | null> => {
    attempted++;
    try {
      const food = (await run()) ?? null;
      if (food && !food.incomplete) return { status: 'found', barcode: code, food, via };
      if (food) partial = partial ?? food;
    } catch (err) {
      if (err instanceof ProviderUnreachableError) unreachable++;
    }
    return null;
  };

  // 1) Open Food Facts (global, includes community-entered Israeli products)
  const off = await attempt('off', () => openFoodFactsProvider.lookupBarcode?.(code, signal));
  if (off) return off;

  // 2) Israeli retail fallback via the CORS proxy, when configured
  if (ilProxyProvider.enabled() && !signal?.aborted) {
    const il = await attempt('il-proxy', () => ilProxyProvider.lookupBarcode?.(code, signal));
    if (il) {
      // Keep nicer community names from a partial OFF entry when the proxy lacks them
      const food = il.food!;
      return {
        ...il,
        food: {
          ...food,
          name: food.name || partial?.name || code,
          nameHe: food.nameHe ?? partial?.nameHe,
          brand: food.brand ?? partial?.brand,
        },
      };
    }
  }

  // 3) USDA branded foods for non-Israeli codes
  if (!code.startsWith('729') && !signal?.aborted) {
    const usda = await attempt('usda', () => usdaProvider.lookupBarcode?.(code, signal));
    if (usda) return usda;
  }

  if (partial) return { status: 'incomplete', barcode: code, food: partial, via: 'off' };
  if (unreachable === attempted) return { status: 'offline', barcode: code };
  return { status: 'not_found', barcode: code };
}

/**
 * Unified barcode lookup:
 * local foods database (custom > cached > bundled seed, normalized GTIN match)
 * -> Open Food Facts -> Israeli retail proxy -> USDA branded.
 * The caller caches any remote hit (`cacheFood`) so the next scan is local.
 */
export async function lookupBarcodeUnified(
  barcode: string,
  ctx: LocalSearchContext,
  signal?: AbortSignal
): Promise<BarcodeLookupResult> {
  const code = cleanBarcode(barcode);
  const key = barcodeKey(code);
  if (!key || code.length < 6) return { status: 'invalid', barcode: code };

  const local = findLocalBarcode(code, ctx);
  if (local) return { status: 'found', barcode: code, food: local, via: 'local' };

  const missedAt = negativeCache.get(key);
  if (missedAt && Date.now() - missedAt < NEGATIVE_TTL_MS) {
    return { status: 'not_found', barcode: code };
  }

  const running = inflight.get(key);
  if (running) return running;

  const task = lookupRemote(code, signal)
    .then((result) => {
      if (result.status === 'not_found') negativeCache.set(key, Date.now());
      return result;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, task);
  return task;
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
  // Resolve against the whole local pool so servings and micronutrients survive
  const byId = new Map(getLocalPool(ctx).map((f) => [f.id, f]));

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

/** Offline starter list for the empty search state: cached + bundled foods, without the user's own. */
export function getStapleFoods(ctx: LocalSearchContext, limit = 25): FoodItem[] {
  return getLocalPool(ctx)
    .filter((f) => !f.isCustom && !f.isRecipe && f.source !== 'custom')
    .slice(0, limit);
}

/** The user's own foods (recipes and custom foods) for the Add Food "My Foods" tab. */
export function getOwnFoods(ctx: LocalSearchContext): { recipes: FoodItem[]; custom: FoodItem[] } {
  const pool = getLocalPool(ctx);
  return {
    recipes: pool.filter((f) => f.isRecipe),
    custom: pool.filter((f) => f.isCustom || f.source === 'custom'),
  };
}
