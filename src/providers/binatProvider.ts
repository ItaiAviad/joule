import { APP_CONFIG } from '@/config/app';
import type { FoodItem } from '@/types/nutrition';
import { fetchJson } from './net';
import type { FoodProvider } from './types';

interface BinatRecord {
  _id?: number;
  Code?: number;
  smlmitzrach?: number;
  shmmitzrach?: string;
  english_name?: string;
  food_energy?: number | string | null;
  protein?: number | string | null;
  carbohydrates?: number | string | null;
  total_fat?: number | string | null;
  total_dietary_fiber?: number | string | null;
  total_sugars?: number | string | null;
  saturated_fat?: number | string | null;
  mono_unsaturated_fat?: number | string | null;
  poly_unsaturated_fat?: number | string | null;
  trans_fatty_acids?: number | string | null;
  cholesterol?: number | string | null;
  sodium?: number | string | null;
  potassium?: number | string | null;
  calcium?: number | string | null;
  iron?: number | string | null;
  magnesium?: number | string | null;
  zinc?: number | string | null;
  vitamin_d?: number | string | null;
  vitamin_c?: number | string | null;
  vitamin_a_re?: number | string | null;
  vitamin_b12?: number | string | null;
  folate?: number | string | null;
  alcohol?: number | string | null;
}

function n(val: number | string | null | undefined): number {
  const parsed = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(parsed) ? parsed : 0;
}

function nOpt(val: number | string | null | undefined): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  const parsed = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(parsed) ? Math.round(parsed * 10) / 10 : undefined;
}

function mapBinatRecord(r: BinatRecord): FoodItem | null {
  const he = (r.shmmitzrach ?? '').trim();
  const en = (r.english_name ?? '').trim();
  const name = en || he;
  if (!name) return null;

  return {
    id: `binat:${r.Code ?? r.smlmitzrach ?? r._id ?? name}`,
    name,
    nameHe: he && he !== name ? he : undefined,
    brand: 'BINAT (Israel MOH)',
    source: 'binat',
    origin: 'binat',
    per100g: {
      calories: Math.round(n(r.food_energy)),
      protein: Math.round(n(r.protein) * 10) / 10,
      carbs: Math.round(n(r.carbohydrates) * 10) / 10,
      fat: Math.round(n(r.total_fat) * 10) / 10,
      fiber: Math.round(n(r.total_dietary_fiber) * 10) / 10,
      sugar: nOpt(r.total_sugars),
      saturatedFat: nOpt(r.saturated_fat),
      monounsaturatedFat: nOpt(r.mono_unsaturated_fat),
      polyunsaturatedFat: nOpt(r.poly_unsaturated_fat),
      transFat: nOpt(r.trans_fatty_acids),
      cholesterol: nOpt(r.cholesterol),
      sodium: nOpt(r.sodium),
      potassium: nOpt(r.potassium),
      calcium: nOpt(r.calcium),
      iron: nOpt(r.iron),
      magnesium: nOpt(r.magnesium),
      zinc: nOpt(r.zinc),
      vitaminD: nOpt(r.vitamin_d),
      vitaminC: nOpt(r.vitamin_c),
      vitaminA: nOpt(r.vitamin_a_re),
      vitaminB12: nOpt(r.vitamin_b12),
      folate: nOpt(r.folate),
      alcohol: nOpt(r.alcohol),
    },
    servings: [{ id: '100g', label: '100g', grams: 100, isDefault: true }],
    updatedAt: new Date().toISOString(),
  };
}

export const binatProvider: FoodProvider = {
  id: 'binat',
  label: 'Israel MOH BINAT (data.gov.il)',

  async search(query: string, signal?: AbortSignal): Promise<FoodItem[]> {
    const q = query.trim();
    if (q.length < 2) return [];

    try {
      const data = await fetchJson<{
        success?: boolean;
        result?: { records?: BinatRecord[] };
      }>(
        `${APP_CONFIG.api.binatUrl}?resource_id=${encodeURIComponent(
          APP_CONFIG.api.binatResourceId
        )}&q=${encodeURIComponent(q)}&limit=15`,
        { signal, timeoutMs: APP_CONFIG.api.searchTimeoutMs }
      );
      if (!data?.success || !data.result?.records) return [];
      return data.result.records
        .map(mapBinatRecord)
        .filter((x): x is FoodItem => x !== null);
    } catch {
      return [];
    }
  },
};
