import { binatProvider } from './binatProvider';
import { lookupRemote, type BarcodeLookupResult } from './barcodeLookup';
import { openFoodFactsProvider } from './openFoodFacts';
import { usdaProvider } from './usdaProvider';
import { findLocalBarcode, getLocalPool, scoreLocalFoods, searchLocalFoods } from './localProvider';
import { APP_CONFIG } from '@/config/app';
import { entryPer100g, entryPortion } from '@/core/portions';
import { barcodeKey, cleanBarcode, expandUpcE, hasValidCheckDigit } from '@/core/barcode';
import { repairBarcode } from '@/core/barcodeRepair';
import { dedupeFoods } from '@/core/foodDb';
import { byUse, rankPredictedFoods, usualFoods, type PredictedFoodRank } from '@/core/foodPrediction';
import { fuzzyScore } from '@/core/fuzzySearch';
import type { FoodOrder } from '@/types/biometric';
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
 * - the user's own foods come first (`rankSearchResults` puts the foods they eat above all),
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
  hebrewQuery: boolean
): number {
  let affinity = nameAffinity(query, item.name);
  if (item.nameHe && hebrewQuery) affinity = Math.max(affinity, nameAffinity(query, item.nameHe));
  let bonus = affinity;
  // A generic reference food that *is* the query outranks any branded product of the same name
  if (affinity > 0 && isGenericFood(item)) bonus += 54;
  if (item.isCustom || item.isRecipe || item.source === 'custom' || item.source === 'recipe') {
    bonus += 24;
  }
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

/** A guess from a typo is not enough to put a food above exact matches */
const MIN_USUAL_MATCH = 40;

/**
 * One ranked list from local + remote results. Local and remote entries
 * compete on the same score (text match + rank bonus) instead of local always
 * being listed first, so strong global matches are not buried under weak
 * local ones. Local records win ties and duplicates.
 *
 * Foods in `usual` (see `getUsualFoods`) that match well come before everything else.
 */
export function rankSearchResults(
  query: string,
  ctx: LocalSearchContext,
  remote: FoodItem[],
  usual?: Map<string, number>
): FoodItem[] {
  const q = query.trim();
  if (!q) return searchLocalFoods('', ctx);
  const hebrew = HEBREW_RE.test(q);

  const topHabit = Math.max(1e-9, ...(usual?.values() ?? []));
  const eaten: { item: FoodItem; score: number }[] = [];
  const local = scoreLocalFoods(q, ctx).filter(({ item, score }) => {
    const habit = usual?.get(item.id);
    if (habit === undefined || score < MIN_USUAL_MATCH) return true;
    eaten.push({ item, score: score + nameAffinity(q, item.name) + (habit / topHabit) * 60 });
    return false;
  });
  const scored = local.map(({ item, score }) => ({
    item,
    // Small edge for vetted, instantly available local data
    score: score + rankBonus(item, q, hebrew) + 3,
  }));
  // Anything in the local pool (even if it did not match, e.g. a renamed edit)
  // shadows its remote twin, by id or by barcode
  const pool = getLocalPool(ctx);
  const poolIds = new Set(pool.map((f) => f.id));
  const poolBarcodes = new Set(pool.map((f) => barcodeKey(f.barcode)).filter((k) => k !== ''));

  for (const item of dedupeFoods(remote)) {
    const bc = barcodeKey(item.barcode);
    if (poolIds.has(item.id) || (bc && poolBarcodes.has(bc))) continue;
    const text = scoreRemote(q, item);
    if (text <= 0) continue;
    scored.push({ item, score: text + rankBonus(item, q, hebrew) });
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
  eaten.sort((a, b) => b.score - a.score);
  return [...eaten.map((x) => x.item), ...lead, ...tail].slice(0, 60);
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

export type { BarcodeLookupResult, BarcodeLookupStatus } from './barcodeLookup';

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

/** The food of a code on this phone: own foods, recipes, earlier lookups, bundled foods, then the log. */
function findOnPhone(code: string, ctx: BarcodeContext): FoodItem | null {
  const upcA = expandUpcE(code);
  const keys = [code, ...(upcA ? [upcA] : [])].map(barcodeKey);
  for (const key of keys) {
    const food = findLocalBarcode(key, ctx);
    if (food) return food;
  }
  const entry = ctx.foodLogs?.find((e) => e.barcode && keys.includes(barcodeKey(e.barcode)));
  return entry ? foodOfEntry(entry, ctx) : null;
}

/** `foodLogs` also finds foods whose record is gone but that are still in the log */
export type BarcodeContext = LocalSearchContext & { foodLogs?: FoodLogEntry[] };

/**
 * Unified barcode lookup: foods on the phone first, without any request; else all suitable
 * sources at once (see `lookupRemote`). A code whose check digit is wrong is also looked up with
 * its likely repairs; `correctedFrom` then holds the code as it was read.
 * The caller caches any remote hit (`cacheFood`) so the next scan is local.
 */
export async function lookupBarcodeUnified(
  barcode: string,
  ctx: BarcodeContext,
  signal?: AbortSignal
): Promise<BarcodeLookupResult> {
  const code = cleanBarcode(barcode);
  const key = barcodeKey(code);
  if (!key || code.length < 6) return { status: 'invalid', barcode: code };

  const local = findOnPhone(code, ctx);
  if (local) return { status: 'found', barcode: code, food: local, via: 'local' };
  if (!hasValidCheckDigit(code)) {
    for (const repaired of repairBarcode(code)) {
      const food = findOnPhone(repaired, ctx);
      if (food) return { status: 'found', barcode: repaired, food, via: 'local', correctedFrom: code };
    }
  }

  const missedAt = negativeCache.get(key);
  if (missedAt && Date.now() - missedAt < NEGATIVE_TTL_MS) {
    return { status: 'not_found', barcode: code };
  }

  const running = inflight.get(key);
  if (running) return running;

  const task = lookupRemote(code, signal)
    .then((result) => {
      if (result.status === 'not_found' && !result.unsure) negativeCache.set(key, Date.now());
      return result;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, task);
  return task;
}

/** The food behind a logged entry, or a copy rebuilt from the entry when it no longer exists. */
export function foodOfEntry(entry: FoodLogEntry, ctx: LocalSearchContext): FoodItem {
  return findLogged(entry, ctx) ?? foodFromEntry(entry);
}

const indexes = new WeakMap<FoodItem[], { byId: Map<string, FoodItem>; byBarcode: Map<string, FoodItem> }>();

/**
 * The stored food of an entry. The barcode is the second way to find it: a food that the user
 * created for a known barcode replaces the old record, and its old name must not come back.
 */
function findLogged(entry: FoodLogEntry, ctx: LocalSearchContext): FoodItem | undefined {
  const pool = getLocalPool(ctx);
  let index = indexes.get(pool);
  if (!index) {
    index = {
      byId: new Map(pool.map((f) => [f.id, f])),
      byBarcode: new Map(pool.filter((f) => f.barcode).map((f) => [barcodeKey(f.barcode), f])),
    };
    indexes.set(pool, index);
  }
  const key = barcodeKey(entry.barcode);
  return index.byId.get(entry.foodId) ?? (key ? index.byBarcode.get(key) : undefined);
}

/** Entries under the id their food has now, so a replaced food and its successor count as one */
const withCurrentIds = (foodLogs: FoodLogEntry[], ctx: LocalSearchContext) =>
  foodLogs.map((entry) => {
    const id = findLogged(entry, ctx)?.id;
    return id && id !== entry.foodId ? { ...entry, foodId: id } : entry;
  });

function foodFromEntry(entry: FoodLogEntry): FoodItem {
  const portion = entryPortion(entry);
  return {
    id: entry.foodId,
    name: entry.foodName,
    nameHe: entry.foodNameHe,
    brand: entry.brand,
    barcode: entry.barcode,
    source: entry.source,
    per100g: entryPer100g(entry),
    // The food record is gone, so keep the serving it was logged with
    servings: [
      ...(portion && !portion.unitKey.startsWith('std:')
        ? [
            {
              id: 'last',
              label: portion.label.replace(/^[\d.]+ × /, ''),
              grams: entry.grams / Math.max(0.1, portion.amount),
              isDefault: true,
            },
          ]
        : []),
      { id: '100g', label: '100g', grams: 100 },
    ],
    updatedAt: entry.createdAt,
  };
}

/** The hour and day that is logged: the order of foods follows what the user eats then */
export interface RankingMoment {
  targetHour: number;
  targetDate?: string;
  /** Default `frequent`; the search always uses that */
  order?: FoodOrder;
}

/** The order of the first list in Add food, for `byUse`. */
export const rankLoggedFoods = (
  foodLogs: FoodLogEntry[],
  ctx: LocalSearchContext,
  opts: RankingMoment
): PredictedFoodRank[] => rankPredictedFoods(withCurrentIds(foodLogs, ctx), opts);

/** Foods from the log, the usual or the last ones first (see `rankPredictedFoods`). */
export function getFrequentFoods(
  foodLogs: FoodLogEntry[],
  ctx: LocalSearchContext,
  opts?: Partial<RankingMoment> & { frequentLimit?: number }
): FoodItem[] {
  return rankLoggedFoods(foodLogs, ctx, {
    targetHour: opts?.targetHour ?? new Date().getHours(),
    targetDate: opts?.targetDate,
    order: opts?.order,
  })
    .slice(0, opts?.frequentLimit ?? APP_CONFIG.defaults.frequentLimit)
    .map((r) => foodOfEntry(r.lastEntry, ctx));
}

/** Foods that go first in search results: id and habit score (see `usualFoods`). */
export const getUsualFoods = (
  foodLogs: FoodLogEntry[],
  ctx: LocalSearchContext,
  { targetHour, targetDate }: RankingMoment
): Map<string, number> => usualFoods(withCurrentIds(foodLogs, ctx), { targetHour, targetDate });

/** The user's recipes and custom foods, each in the same order (see `byUse`). */
export function getOwnFoods(
  ctx: LocalSearchContext,
  foodLogs: FoodLogEntry[],
  opts: RankingMoment
): { recipes: FoodItem[]; custom: FoodItem[] } {
  const ranks = rankLoggedFoods(foodLogs, ctx, opts);
  const pool = getLocalPool(ctx);
  return {
    recipes: byUse(pool.filter((f) => f.isRecipe), ranks),
    custom: byUse(pool.filter((f) => f.isCustom || f.source === 'custom'), ranks),
  };
}
