import { APP_CONFIG } from '@/config/app';
import { barcodeVariants, cleanBarcode } from '@/core/barcode';
import { hasNutrition } from '@/core/foodDb';
import type { FoodItem, NutrientProfile, ServingOption } from '@/types/nutrition';
import { fetchJson, ProviderUnreachableError } from './net';
import type { FoodProvider } from './types';

interface OffProduct {
  code?: string;
  product_name?: string;
  product_name_en?: string;
  product_name_he?: string;
  generic_name?: string;
  generic_name_en?: string;
  generic_name_he?: string;
  abbreviated_product_name?: string;
  /** Comma-separated string (product API) or tagged array like ["xx:Tnuva"] (search API) */
  brands?: string | string[];
  quantity?: string;
  serving_size?: string;
  serving_quantity?: number | string;
  nutriments?: Record<string, number | string | undefined>;
}

const OFF_FIELDS = [
  'code',
  'product_name',
  'product_name_en',
  'product_name_he',
  'generic_name',
  'generic_name_en',
  'generic_name_he',
  'abbreviated_product_name',
  'brands',
  'quantity',
  'serving_size',
  'serving_quantity',
  'nutriments',
].join(',');

const HEBREW_RE = /[\u0590-\u05FF]/;

function num(v: number | string | undefined): number | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : undefined;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Map an Open Food Facts product to a FoodItem.
 * Tolerates partial community entries: names in any language field, energy in
 * kJ only, values entered per serving only, salt without sodium. Products with
 * a name but no nutrition are returned flagged `incomplete` (never as a 0 kcal
 * "hit") so the caller can ask the user to complete them.
 */
export function mapOffProduct(p: OffProduct): FoodItem | null {
  const first = (...vals: (string | undefined)[]) =>
    vals.map((v) => (v ?? '').trim()).find((v) => v.length > 0) ?? '';

  // The search API returns brands as a language-tagged array, the product API as a string.
  // Assuming a string here used to throw and silently discard every fast-search result.
  const rawBrand = Array.isArray(p.brands) ? p.brands[0] : p.brands?.split(',')[0];
  const brand = rawBrand?.replace(/^[a-z]{2}:/i, '').trim() || undefined;
  const heName = first(
    p.product_name_he,
    p.generic_name_he,
    HEBREW_RE.test(p.product_name ?? '') ? p.product_name : undefined
  );
  const latinName = first(
    p.product_name_en,
    !HEBREW_RE.test(p.product_name ?? '') ? p.product_name : undefined,
    p.generic_name_en,
    !HEBREW_RE.test(p.generic_name ?? '') ? p.generic_name : undefined,
    p.abbreviated_product_name
  );
  const displayName = latinName || heName || first(p.product_name, p.generic_name);
  if (!displayName) return null;

  const n = p.nutriments ?? {};
  const servingQty = num(p.serving_quantity) ?? 0;
  // Per-100g value, falling back to the per-serving value scaled by serving weight
  const per100 = (key: string): number | undefined => {
    const direct = num(n[`${key}_100g`]);
    if (direct !== undefined) return direct;
    const perServing = num(n[`${key}_serving`]);
    if (perServing !== undefined && servingQty > 0) return (perServing * 100) / servingQty;
    return undefined;
  };

  const kcal = per100('energy-kcal');
  const kj = per100('energy-kj') ?? per100('energy');
  const calories = kcal ?? (kj !== undefined ? kj / 4.184 : 0);

  const sodiumG = per100('sodium');
  const saltG = per100('salt');
  const sodiumMg =
    sodiumG !== undefined ? sodiumG * 1000 : saltG !== undefined ? saltG * 400 : undefined;
  const opt = (key: string, scale = 1): number | undefined => {
    const v = per100(key);
    return v === undefined ? undefined : round1(v * scale);
  };

  const per100g: NutrientProfile = {
    calories: Math.round(calories),
    protein: round1(per100('proteins') ?? 0),
    carbs: round1(per100('carbohydrates') ?? 0),
    fat: round1(per100('fat') ?? 0),
    fiber: round1(per100('fiber') ?? 0),
    sugar: opt('sugars'),
    addedSugar: opt('added-sugars'),
    saturatedFat: opt('saturated-fat'),
    transFat: opt('trans-fat'),
    cholesterol: opt('cholesterol', 1000),
    sodium: sodiumMg !== undefined ? Math.round(sodiumMg) : undefined,
    potassium: opt('potassium', 1000),
    calcium: opt('calcium', 1000),
    iron: opt('iron', 1000),
    caffeine: opt('caffeine', 1000),
  };

  const servings: ServingOption[] = [{ id: '100g', label: '100g', grams: 100 }];
  if (servingQty > 0 && servingQty !== 100) {
    servings.unshift({
      id: 'serving',
      label: p.serving_size ? `1 serving (${p.serving_size})` : `1 serving (${servingQty}g)`,
      grams: servingQty,
      isDefault: true,
    });
  } else {
    servings[0]!.isDefault = true;
  }

  const code = cleanBarcode(p.code);
  return {
    id: `off:${code || displayName.toLowerCase().replace(/\s+/g, '-')}`,
    name: displayName,
    nameHe: heName && heName !== displayName ? heName : undefined,
    brand,
    barcode: code || undefined,
    source: 'off',
    origin: 'off',
    per100g,
    servings,
    incomplete: hasNutrition(per100g) ? undefined : true,
    updatedAt: new Date().toISOString(),
  };
}

export const openFoodFactsProvider: FoodProvider = {
  id: 'off',
  label: 'Open Food Facts (IL + Global)',

  /**
   * Product lookup. The IL and world hosts serve the same database, so a single
   * host is queried; each written form of the code (scanned, GTIN-13, UPC-A) is
   * tried before reporting a miss. Throws ProviderUnreachableError when offline.
   */
  async lookupBarcode(barcode: string, signal?: AbortSignal): Promise<FoodItem | null> {
    const variants = barcodeVariants(barcode);
    let unreachable = false;
    let partial: FoodItem | null = null;

    for (const code of variants) {
      try {
        const data = await fetchJson<{ status?: number; product?: OffProduct }>(
          `${APP_CONFIG.api.offUrl}/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}`,
          { signal, timeoutMs: APP_CONFIG.api.lookupTimeoutMs }
        );
        if (data?.status === 1 && data.product) {
          const mapped = mapOffProduct({ ...data.product, code: cleanBarcode(barcode) });
          if (mapped && !mapped.incomplete) return mapped;
          partial = partial ?? mapped;
        }
      } catch (err) {
        if (signal?.aborted) return null;
        if (err instanceof ProviderUnreachableError) unreachable = true;
      }
    }
    if (partial) return partial;
    if (unreachable) throw new ProviderUnreachableError();
    return null;
  },

  async search(query: string, signal?: AbortSignal): Promise<FoodItem[]> {
    const q = query.trim();
    if (q.length < 2) return [];
    const hasHebrew = HEBREW_RE.test(q);
    const timeoutMs = APP_CONFIG.api.searchTimeoutMs;
    const usable = (raw: OffProduct[]) =>
      raw
        .map(mapOffProduct)
        // Nameless or nutrition-less community stubs are noise in search results
        .filter((x): x is FoodItem => x !== null && !x.incomplete);

    // 1) Fast Search-a-licious API (global + brands, ~150-300ms, CORS-friendly)
    try {
      const data = await fetchJson<{ hits?: OffProduct[]; products?: OffProduct[] }>(
        `https://search.openfoodfacts.org/search?q=${encodeURIComponent(
          q
        )}&page_size=20&fields=${OFF_FIELDS}&langs=${hasHebrew ? 'he,en' : 'en,he'}`,
        { signal, timeoutMs }
      );
      const mapped = usable(data?.hits ?? data?.products ?? []);
      if (mapped.length > 0) return mapped;
    } catch {
      if (signal?.aborted) return [];
    }

    // 2) Classic Open Food Facts search fallback (world for Latin, IL for Hebrew queries)
    const base = hasHebrew ? APP_CONFIG.api.offIlUrl : APP_CONFIG.api.offUrl;
    try {
      const data = await fetchJson<{ products?: OffProduct[] }>(
        `${base}/cgi/search.pl?search_terms=${encodeURIComponent(
          q
        )}&search_simple=1&action=process&json=1&page_size=12&fields=${OFF_FIELDS}`,
        { signal, timeoutMs }
      );
      return usable(data?.products ?? []);
    } catch {
      return [];
    }
  },
};
