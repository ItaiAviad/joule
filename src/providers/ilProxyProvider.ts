import { APP_CONFIG } from '@/config/app';
import { cleanBarcode } from '@/core/barcode';
import { hasNutrition } from '@/core/foodDb';
import type { FoodItem, NutrientProfile, ServingOption } from '@/types/nutrition';
import { fetchJson } from './net';
import type { FoodProvider } from './types';

/** Normalized product returned by the barcode fallback proxy (see `worker/`). */
export interface ProxyProduct {
  barcode: string;
  name?: string;
  nameHe?: string;
  brand?: string;
  /** Nutrients per 100 g/ml (kcal, grams; mg for sodium/cholesterol/minerals) */
  per100g: Partial<NutrientProfile>;
  servingGrams?: number;
  servingLabel?: string;
  /** Upstream source id, e.g. "rami-levy" */
  source?: string;
}

interface ProxyResponse {
  found?: boolean;
  product?: ProxyProduct;
}

const round1 = (n: number | undefined) =>
  n === undefined || !Number.isFinite(n) ? undefined : Math.round(n * 10) / 10;

export function mapProxyProduct(p: ProxyProduct, scannedBarcode: string): FoodItem | null {
  const name = (p.name || p.nameHe || '').trim();
  if (!name) return null;
  const n = p.per100g ?? {};
  const per100g: NutrientProfile = {
    calories: Math.round(n.calories ?? 0),
    protein: round1(n.protein) ?? 0,
    carbs: round1(n.carbs) ?? 0,
    fat: round1(n.fat) ?? 0,
    fiber: round1(n.fiber) ?? 0,
    sugar: round1(n.sugar),
    saturatedFat: round1(n.saturatedFat),
    transFat: round1(n.transFat),
    cholesterol: round1(n.cholesterol),
    sodium: round1(n.sodium),
    calcium: round1(n.calcium),
    potassium: round1(n.potassium),
    iron: round1(n.iron),
  };
  if (!hasNutrition(per100g)) return null;

  const servings: ServingOption[] = [{ id: '100g', label: '100g', grams: 100 }];
  if (p.servingGrams && p.servingGrams > 0 && p.servingGrams !== 100) {
    servings.unshift({
      id: 'serving',
      label: p.servingLabel || `1 serving (${p.servingGrams}g)`,
      grams: p.servingGrams,
      isDefault: true,
    });
  } else {
    servings[0]!.isDefault = true;
  }

  const code = cleanBarcode(scannedBarcode);
  const nameHe = (p.nameHe ?? '').trim();
  return {
    id: `il:${code}`,
    name,
    nameHe: nameHe && nameHe !== name ? nameHe : undefined,
    brand: p.brand?.trim() || undefined,
    barcode: code,
    source: 'local',
    origin: 'il-proxy',
    per100g,
    servings,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Barcode fallback through a tiny CORS proxy (Cloudflare Worker in `worker/`)
 * that queries Israeli retail catalogs browsers cannot call directly.
 * Disabled unless `VITE_BARCODE_PROXY_URL` is configured.
 */
export const ilProxyProvider: FoodProvider & { enabled: () => boolean } = {
  id: 'il-proxy',
  label: 'Israeli retail fallback (proxy)',

  enabled: () => APP_CONFIG.api.barcodeProxyUrl.length > 0,

  async search(): Promise<FoodItem[]> {
    return [];
  },

  async lookupBarcode(barcode: string, signal?: AbortSignal): Promise<FoodItem | null> {
    const code = cleanBarcode(barcode);
    if (!code || !APP_CONFIG.api.barcodeProxyUrl) return null;
    const data = await fetchJson<ProxyResponse>(
      `${APP_CONFIG.api.barcodeProxyUrl}/barcode/${encodeURIComponent(code)}`,
      { signal, timeoutMs: APP_CONFIG.api.lookupTimeoutMs }
    );
    return data?.found && data.product ? mapProxyProduct(data.product, code) : null;
  },
};
