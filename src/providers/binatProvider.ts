import { APP_CONFIG } from '@/config/app';
import type { FoodItem } from '@/types/nutrition';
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
  sodium?: number | string | null;
  potassium?: number | string | null;
  calcium?: number | string | null;
  iron?: number | string | null;
  vitamin_c?: number | string | null;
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
    per100g: {
      calories: Math.round(n(r.food_energy)),
      protein: Math.round(n(r.protein) * 10) / 10,
      carbs: Math.round(n(r.carbohydrates) * 10) / 10,
      fat: Math.round(n(r.total_fat) * 10) / 10,
      fiber: Math.round(n(r.total_dietary_fiber) * 10) / 10,
      sugar: nOpt(r.total_sugars),
      saturatedFat: nOpt(r.saturated_fat),
      sodium: nOpt(r.sodium),
      potassium: nOpt(r.potassium),
      calcium: nOpt(r.calcium),
      iron: nOpt(r.iron),
      vitaminC: nOpt(r.vitamin_c),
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
      const url = `${APP_CONFIG.api.binatUrl}?resource_id=${encodeURIComponent(
        APP_CONFIG.api.binatResourceId
      )}&q=${encodeURIComponent(q)}&limit=15`;
      const res = await fetch(url, { signal });
      if (!res.ok) return [];
      const data = (await res.json()) as {
        success?: boolean;
        result?: { records?: BinatRecord[] };
      };
      if (!data.success || !data.result?.records) return [];
      return data.result.records
        .map(mapBinatRecord)
        .filter((x): x is FoodItem => x !== null);
    } catch {
      return [];
    }
  },
};
