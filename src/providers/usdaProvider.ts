import type { FoodItem } from '@/types/nutrition';
import type { FoodProvider } from './types';

interface UsdaNutrient {
  nutrientId?: number;
  nutrientNumber?: string;
  value?: number;
}

interface UsdaFood {
  fdcId?: number;
  description?: string;
  brandOwner?: string;
  brandName?: string;
  gtinUpc?: string;
  servingSize?: number;
  servingSizeUnit?: string;
  foodNutrients?: UsdaNutrient[];
}

function getNutrient(list: UsdaNutrient[] | undefined, ids: number[]): number {
  if (!list) return 0;
  const hit = list.find((n) => n.nutrientId !== undefined && ids.includes(n.nutrientId));
  return typeof hit?.value === 'number' && Number.isFinite(hit.value) ? hit.value : 0;
}

function getNutrientOpt(list: UsdaNutrient[] | undefined, ids: number[]): number | undefined {
  if (!list) return undefined;
  const hit = list.find((n) => n.nutrientId !== undefined && ids.includes(n.nutrientId));
  return typeof hit?.value === 'number' && Number.isFinite(hit.value)
    ? Math.round(hit.value * 10) / 10
    : undefined;
}

function mapUsdaFood(f: UsdaFood): FoodItem | null {
  const name = (f.description ?? '').trim();
  if (!name) return null;
  const n = f.foodNutrients;

  const servings: FoodItem['servings'] = [{ id: '100g', label: '100g', grams: 100 }];
  if (f.servingSize && f.servingSize > 0 && f.servingSize !== 100) {
    const unit = f.servingSizeUnit || 'g';
    servings.unshift({
      id: 'serving',
      label: `1 serving (${Math.round(f.servingSize)}${unit})`,
      grams: Math.round(f.servingSize),
      isDefault: true,
    });
  } else {
    servings[0]!.isDefault = true;
  }

  return {
    id: `usda:${f.fdcId ?? name.toLowerCase()}`,
    name,
    brand: f.brandName || f.brandOwner || 'USDA',
    barcode: f.gtinUpc || undefined,
    source: 'usda',
    per100g: {
      calories: Math.round(getNutrient(n, [1008, 2047, 2048])),
      protein: Math.round(getNutrient(n, [1003]) * 10) / 10,
      carbs: Math.round(getNutrient(n, [1005]) * 10) / 10,
      fat: Math.round(getNutrient(n, [1004]) * 10) / 10,
      fiber: Math.round(getNutrient(n, [1079]) * 10) / 10,
      sugar: getNutrientOpt(n, [2000, 1063]),
      addedSugar: getNutrientOpt(n, [1235]),
      saturatedFat: getNutrientOpt(n, [1258]),
      monounsaturatedFat: getNutrientOpt(n, [1292]),
      polyunsaturatedFat: getNutrientOpt(n, [1293]),
      transFat: getNutrientOpt(n, [1257]),
      cholesterol: getNutrientOpt(n, [1253]),
      sodium: getNutrientOpt(n, [1093]),
      potassium: getNutrientOpt(n, [1092]),
      calcium: getNutrientOpt(n, [1087]),
      iron: getNutrientOpt(n, [1089]),
      magnesium: getNutrientOpt(n, [1090]),
      zinc: getNutrientOpt(n, [1095]),
      vitaminD: getNutrientOpt(n, [1114]),
      vitaminC: getNutrientOpt(n, [1162]),
      vitaminA: getNutrientOpt(n, [1106]),
      vitaminB12: getNutrientOpt(n, [1178]),
      folate: getNutrientOpt(n, [1177]),
      caffeine: getNutrientOpt(n, [1057]),
      alcohol: getNutrientOpt(n, [1018]),
    },
    servings,
    updatedAt: new Date().toISOString(),
  };
}

export const usdaProvider: FoodProvider = {
  id: 'usda',
  label: 'USDA FoodData Central (US)',

  async search(query: string, signal?: AbortSignal): Promise<FoodItem[]> {
    const q = query.trim();
    // Skip USDA for pure Hebrew queries to avoid unnecessary calls
    if (q.length < 2 || /[\u0590-\u05FF]/.test(q)) return [];

    const apiKey = import.meta.env.VITE_USDA_API_KEY || 'DEMO_KEY';
    try {
      // Prioritize USDA Foundation & SR Legacy whole foods so generic items aren't drowned out by branded products
      const url = `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(
        apiKey
      )}&query=${encodeURIComponent(q)}&pageSize=12&dataType=Foundation,SR%20Legacy`;
      const res = await fetch(url, { signal });
      if (!res.ok) return [];
      const data = (await res.json()) as { foods?: UsdaFood[] };
      return (data.foods ?? [])
        .map(mapUsdaFood)
        .filter((x): x is FoodItem => x !== null);
    } catch {
      return [];
    }
  },
};
