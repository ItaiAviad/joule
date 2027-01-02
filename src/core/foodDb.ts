import { barcodeKey } from './barcode';
import type { FoodItem, FoodLogEntry, NutrientProfile } from '@/types/nutrition';

/**
 * Pure food-record lifecycle rules: identity, deduplication, merging bundled
 * seed data with the user's local records, cache eviction, and the
 * "foods database only" file format used to commit collected foods back
 * into the repo (`src/data/collectedFoods.json`).
 */

export const FOODS_DB_KIND = 'joule-foods';
export const FOODS_DB_SCHEMA_VERSION = 1;

export interface FoodsDatabaseFile {
  app: string;
  kind: typeof FOODS_DB_KIND;
  schemaVersion: number;
  exportedAt: string;
  foods: FoodItem[];
}

/** Identity used for deduplication: normalized barcode when present, else id. */
export function foodKey(item: Pick<FoodItem, 'id' | 'barcode'>): string {
  const bc = barcodeKey(item.barcode);
  return bc ? `bc:${bc}` : `id:${item.id}`;
}

/** Other names shown beside a food. The user named their own foods, so those show only the brand. */
export function foodSubtitles(food: Pick<FoodItem, 'isCustom' | 'source' | 'nameHe' | 'brand'>): string[] {
  const own = food.isCustom || food.source === 'custom';
  return [own ? undefined : food.nameHe, food.brand].filter((t): t is string => Boolean(t?.trim()));
}

/** The one text behind a food's name in a list: the brand, unless the name already says it; else its other name. */
export function foodDetail(food: Parameters<typeof foodSubtitles>[0] & Pick<FoodItem, 'name'>): string | undefined {
  const name = food.name.toLowerCase();
  const brand = food.source === 'recipe' ? undefined : food.brand?.split(',')[0]!.trim();
  return [brand, ...foodSubtitles({ ...food, brand: undefined })].find((t) => t && !name.includes(t.toLowerCase()));
}

/** The same for a logged food */
export const entryDetail = (e: Pick<FoodLogEntry, 'foodName' | 'foodNameHe' | 'brand' | 'source'>) =>
  foodDetail({ name: e.foodName, nameHe: e.foodNameHe, brand: e.brand, source: e.source });

/** True when a profile carries at least one real energy/macro value. */
export function hasNutrition(p: NutrientProfile | undefined): boolean {
  if (!p) return false;
  return p.calories > 0 || p.protein > 0 || p.carbs > 0 || p.fat > 0;
}

/** Drop later duplicates (same id or same barcode); earlier entries win. */
export function dedupeFoods(items: FoodItem[]): FoodItem[] {
  const seenIds = new Set<string>();
  const seenBarcodes = new Set<string>();
  const out: FoodItem[] = [];
  for (const item of items) {
    const bc = barcodeKey(item.barcode);
    if (seenIds.has(item.id) || (bc && seenBarcodes.has(bc))) continue;
    seenIds.add(item.id);
    if (bc) seenBarcodes.add(bc);
    out.push(item);
  }
  return out;
}

/** Which of a cached copy and a bundled seed copy of the same food should be used. */
function preferCachedOverSeed(cached: FoodItem, seed: FoodItem): boolean {
  if (cached.userEdited) return true;
  // A newer build can ship corrected values: the fresher record wins.
  return cached.updatedAt >= seed.updatedAt;
}

/**
 * Merge every local layer into one deduplicated pool.
 * Precedence: user's custom foods > recipes > cached remote lookups vs bundled
 * seed (user-edited or fresher record wins). Stale cached copies never shadow
 * corrected seed data shipped in a newer build, and user edits are never lost.
 */
export function mergeFoodPools(layers: {
  customFoods: FoodItem[];
  recipeFoods?: FoodItem[];
  cachedFoods: FoodItem[];
  seedFoods: FoodItem[];
}): FoodItem[] {
  const seedByKey = new Map<string, FoodItem>();
  const seedById = new Map<string, FoodItem>();
  for (const s of layers.seedFoods) {
    seedById.set(s.id, s);
    const key = foodKey(s);
    if (!seedByKey.has(key)) seedByKey.set(key, s);
  }

  const cached = layers.cachedFoods.filter((c) => {
    const seed = seedById.get(c.id) ?? seedByKey.get(foodKey(c));
    return !seed || preferCachedOverSeed(c, seed);
  });

  return dedupeFoods([
    ...layers.customFoods,
    ...(layers.recipeFoods ?? []),
    ...cached,
    ...layers.seedFoods,
  ]);
}

/** Find a food by barcode across layers using normalized GTIN comparison. */
export function findByBarcode(barcode: string, pool: FoodItem[]): FoodItem | null {
  const key = barcodeKey(barcode);
  if (!key) return null;
  return pool.find((f) => f.barcode && barcodeKey(f.barcode) === key) ?? null;
}

/**
 * Choose which cached foods to evict once the cache outgrows `cap`.
 * Barcode-bound, user-edited and still-referenced foods are never evicted, so a
 * scanned product keeps resolving locally forever.
 */
export function selectCacheEvictions(
  cachedNewestFirst: FoodItem[],
  cap: number,
  isProtected: (food: FoodItem) => boolean = () => false
): FoodItem[] {
  if (cachedNewestFirst.length <= cap) return [];
  const evict: FoodItem[] = [];
  let overflow = cachedNewestFirst.length - cap;
  for (let i = cachedNewestFirst.length - 1; i >= 0 && overflow > 0; i--) {
    const food = cachedNewestFirst[i]!;
    if (food.barcode || food.userEdited || isProtected(food)) continue;
    evict.push(food);
    overflow--;
  }
  return evict;
}

/** Strip device-local state so a record is safe to ship as bundled seed data. */
export function toSeedFood(food: FoodItem): FoodItem {
  const { isCustom: _isCustom, isRecipe: _isRecipe, userEdited: _edited, incomplete: _inc, ...rest } = food;
  void _isCustom;
  void _isRecipe;
  void _edited;
  void _inc;
  return {
    ...rest,
    barcode: food.barcode ? barcodeKeyToDisplay(food.barcode) : undefined,
    // Bundled records are no longer "custom"; keep the original provider badge otherwise
    source: food.source === 'custom' ? 'local' : food.source,
    origin: food.origin ?? (food.source === 'custom' ? 'manual' : undefined),
  };
}

/** Store barcodes as plain digits (scanner noise removed) without changing their length. */
function barcodeKeyToDisplay(raw: string): string {
  return raw.replace(/\D+/g, '');
}

/**
 * Build the "foods database only" export: the user's custom foods and cached
 * lookups merged over the foods already bundled in this build, so the file can
 * replace `src/data/collectedFoods.json` as-is. Sorted for stable git diffs.
 */
export function buildFoodsDatabase(opts: {
  appName: string;
  customFoods: FoodItem[];
  cachedFoods: FoodItem[];
  bundledFoods?: FoodItem[];
  exportedAt?: string;
}): FoodsDatabaseFile {
  const merged = dedupeFoods([
    ...opts.customFoods,
    ...opts.cachedFoods,
    ...(opts.bundledFoods ?? []),
  ])
    .filter((f) => !f.isRecipe && f.source !== 'recipe' && f.source !== 'quick')
    .filter((f) => !f.incomplete && hasNutrition(f.per100g))
    // Curated seed entries already live in the repo's TypeScript seed files
    .filter((f) => !f.id.startsWith('seed:') || f.userEdited)
    .map(toSeedFood)
    .sort((a, b) => a.id.localeCompare(b.id));

  return {
    app: opts.appName,
    kind: FOODS_DB_KIND,
    schemaVersion: FOODS_DB_SCHEMA_VERSION,
    exportedAt: opts.exportedAt ?? new Date().toISOString(),
    foods: merged,
  };
}

function isFoodLike(v: unknown): v is FoodItem {
  if (!v || typeof v !== 'object') return false;
  const f = v as Partial<FoodItem>;
  return (
    typeof f.id === 'string' &&
    typeof f.name === 'string' &&
    !!f.per100g &&
    typeof f.per100g === 'object' &&
    typeof f.per100g.calories === 'number' &&
    Array.isArray(f.servings)
  );
}

/** Whether parsed JSON is a foods-only database file (vs. a full backup). */
export function isFoodsDatabaseFile(parsed: unknown): parsed is FoodsDatabaseFile {
  return (
    !!parsed &&
    typeof parsed === 'object' &&
    (parsed as { kind?: unknown }).kind === FOODS_DB_KIND &&
    Array.isArray((parsed as { foods?: unknown }).foods)
  );
}

/** Validate foods from a foods database file (or a bare array), dropping malformed rows. */
export function parseFoodsDatabase(parsed: unknown): FoodItem[] {
  const list = Array.isArray(parsed)
    ? parsed
    : isFoodsDatabaseFile(parsed)
      ? parsed.foods
      : [];
  return dedupeFoods(list.filter(isFoodLike));
}
