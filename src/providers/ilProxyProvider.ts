import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { APP_CONFIG } from '@/config/app';
import { cleanBarcode } from '@/core/barcode';
import { hasNutrition } from '@/core/foodDb';
import {
  parseRamiLevy,
  RAMI_LEVY_HEADERS,
  RAMI_LEVY_URL,
  ramiLevyQuery,
  type RetailProduct,
} from '@/core/ramiLevy';
import type { FoodItem, NutrientProfile, ServingOption } from '@/types/nutrition';
import { fetchJson, ProviderUnreachableError } from './net';
import type { FoodProvider } from './types';

interface ProxyResponse {
  found?: boolean;
  product?: RetailProduct;
}

const round1 = (n: number | undefined) =>
  n === undefined || !Number.isFinite(n) ? undefined : Math.round(n * 10) / 10;

export function mapRetailProduct(p: RetailProduct, scannedBarcode: string): FoodItem | null {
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

/** Native HTTP has no CORS, so the installed app reaches the catalog without a server. */
async function lookupNative(code: string): Promise<RetailProduct | null> {
  const timeout = APP_CONFIG.api.lookupTimeoutMs;
  try {
    const res = await CapacitorHttp.post({
      url: RAMI_LEVY_URL,
      headers: RAMI_LEVY_HEADERS,
      data: ramiLevyQuery(code),
      connectTimeout: timeout,
      readTimeout: timeout,
    });
    if (res.status !== 200) throw new ProviderUnreachableError(`HTTP ${res.status}`);
    return parseRamiLevy(res.data, code);
  } catch (err) {
    if (err instanceof ProviderUnreachableError) throw err;
    throw new ProviderUnreachableError(err instanceof Error ? err.message : 'Network error');
  }
}

/**
 * Israeli retail fallback for barcodes Open Food Facts lacks. The installed app
 * calls the catalog directly; the web app needs the optional CORS proxy in
 * `worker/` (`VITE_BARCODE_PROXY_URL`).
 */
export const ilProxyProvider: FoodProvider & { enabled: () => boolean } = {
  id: 'il-proxy',
  label: 'Israeli retail fallback',

  enabled: () => Capacitor.isNativePlatform() || APP_CONFIG.api.barcodeProxyUrl.length > 0,

  async search(): Promise<FoodItem[]> {
    return [];
  },

  async lookupBarcode(barcode: string, signal?: AbortSignal): Promise<FoodItem | null> {
    const code = cleanBarcode(barcode);
    if (!code) return null;
    if (Capacitor.isNativePlatform()) {
      const product = await lookupNative(code);
      return product ? mapRetailProduct(product, code) : null;
    }
    if (!APP_CONFIG.api.barcodeProxyUrl) return null;
    const data = await fetchJson<ProxyResponse>(
      `${APP_CONFIG.api.barcodeProxyUrl}/barcode/${encodeURIComponent(code)}`,
      { signal, timeoutMs: APP_CONFIG.api.lookupTimeoutMs }
    );
    return data?.found && data.product ? mapRetailProduct(data.product, code) : null;
  },
};
