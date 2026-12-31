import { APP_CONFIG } from '@/config/app';
import type { FoodItem, ServingOption } from '@/types/nutrition';
import type { FoodProvider } from './types';

interface OffProduct {
  code?: string;
  product_name?: string;
  product_name_en?: string;
  product_name_he?: string;
  brands?: string;
  serving_size?: string;
  serving_quantity?: number | string;
  nutriments?: Record<string, number | string | undefined>;
}

function num(v: number | string | undefined): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

function mapOffProduct(p: OffProduct): FoodItem | null {
  const nameEn = (p.product_name_en || p.product_name || '').trim();
  const nameHe = (p.product_name_he || '').trim();
  const displayName = nameEn || nameHe;
  if (!displayName) return null;

  const n = p.nutriments ?? {};
  const calories =
    num(n['energy-kcal_100g']) ||
    (num(n['energy-kj_100g']) ? Math.round(num(n['energy-kj_100g']) / 4.184) : 0);

  const servings: ServingOption[] = [{ id: '100g', label: '100g', grams: 100 }];
  const servingQty = num(p.serving_quantity);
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

  return {
    id: `off:${p.code || displayName.toLowerCase().replace(/\s+/g, '-')}`,
    name: displayName,
    nameHe: nameHe && nameHe !== displayName ? nameHe : undefined,
    brand: p.brands?.split(',')[0]?.trim() || undefined,
    barcode: p.code || undefined,
    source: 'off',
    per100g: {
      calories: Math.round(calories),
      protein: Math.round(num(n['proteins_100g']) * 10) / 10,
      carbs: Math.round(num(n['carbohydrates_100g']) * 10) / 10,
      fat: Math.round(num(n['fat_100g']) * 10) / 10,
      fiber: Math.round(num(n['fiber_100g']) * 10) / 10,
      sugar: n['sugars_100g'] !== undefined ? Math.round(num(n['sugars_100g']) * 10) / 10 : undefined,
      saturatedFat:
        n['saturated-fat_100g'] !== undefined
          ? Math.round(num(n['saturated-fat_100g']) * 10) / 10
          : undefined,
      sodium:
        n['sodium_100g'] !== undefined ? Math.round(num(n['sodium_100g']) * 1000) : undefined,
    },
    servings,
    updatedAt: new Date().toISOString(),
  };
}

export const openFoodFactsProvider: FoodProvider = {
  id: 'off',
  label: 'Open Food Facts (IL + Global)',

  async lookupBarcode(barcode: string, signal?: AbortSignal): Promise<FoodItem | null> {
    const clean = barcode.trim();
    if (!clean) return null;

    // Prefer IL mirror for 729 Israeli barcodes, fall back to world
    const bases = clean.startsWith('729')
      ? [APP_CONFIG.api.offIlUrl, APP_CONFIG.api.offUrl]
      : [APP_CONFIG.api.offUrl];

    for (const base of bases) {
      try {
        const res = await fetch(
          `${base}/api/v2/product/${encodeURIComponent(clean)}.json?fields=code,product_name,product_name_en,product_name_he,brands,serving_size,serving_quantity,nutriments`,
          { signal }
        );
        if (!res.ok) continue;
        const data = (await res.json()) as { status?: number; product?: OffProduct };
        if (data.status === 1 && data.product) {
          const mapped = mapOffProduct({ ...data.product, code: clean });
          if (mapped) return mapped;
        }
      } catch {
        // try next base or return null offline
      }
    }
    return null;
  },

  async search(query: string, signal?: AbortSignal): Promise<FoodItem[]> {
    const q = query.trim();
    if (q.length < 2) return [];
    const hasHebrew = /[\u0590-\u05FF]/.test(q);
    const fields =
      'code,product_name,product_name_en,product_name_he,brands,serving_size,serving_quantity,nutriments';

    // 1) Fast Search-a-licious API (global + brands like MyProtein, ~150-300ms, CORS-friendly)
    try {
      const searchUrl = `https://search.openfoodfacts.org/search?q=${encodeURIComponent(
        q
      )}&page_size=15&fields=${fields}${hasHebrew ? '&langs=he,en' : ''}`;
      const res = await fetch(searchUrl, { signal });
      if (res.ok) {
        const data = (await res.json()) as { hits?: OffProduct[]; products?: OffProduct[] };
        const raw = data.hits ?? data.products ?? [];
        const mapped = raw.map(mapOffProduct).filter((x): x is FoodItem => x !== null);
        if (mapped.length > 0) return mapped;
      }
    } catch (err) {
      if (signal?.aborted) return [];
      void err;
    }

    // 2) Classic Open Food Facts mirror fallback
    const base = hasHebrew ? APP_CONFIG.api.offIlUrl : APP_CONFIG.api.offUrl;
    try {
      const url = `${base}/cgi/search.pl?search_terms=${encodeURIComponent(
        q
      )}&search_simple=1&action=process&json=1&page_size=12&fields=${fields}`;
      const res = await fetch(url, { signal });
      if (!res.ok) return [];
      const data = (await res.json()) as { products?: OffProduct[] };
      return (data.products ?? [])
        .map(mapOffProduct)
        .filter((x): x is FoodItem => x !== null);
    } catch {
      return [];
    }
  },
};
