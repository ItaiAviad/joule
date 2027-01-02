import { APP_CONFIG } from '@/config/app';
import { barcodeKey, cleanBarcode, expandUpcE } from '@/core/barcode';
import { hasNutrition } from '@/core/foodDb';
import { estimateCaloriesFromMacros } from '@/core/nutrition';
import type { RetailProduct } from '@/core/retailProduct';
import type { FoodItem } from '@/types/nutrition';
import { fetchJson } from './net';
import type { FoodProvider } from './types';

const USDA_SEARCH_URL = 'https://api.nal.usda.gov/fdc/v1/foods/search';
const usdaKey = () => encodeURIComponent(import.meta.env.VITE_USDA_API_KEY || 'DEMO_KEY');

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

  // Foundation foods often omit Energy and report fat/carbs under alternate ids
  // (1085 "Total fat (NLEA)", 1050 "Carbohydrate, by summation"); without these
  // fallbacks staples like olive oil came back as 0 kcal.
  const protein = getNutrient(n, [1003]);
  const carbs = getNutrient(n, [1005]) || getNutrient(n, [1050]);
  const fat = getNutrient(n, [1004]) || getNutrient(n, [1085]);
  const energy =
    getNutrient(n, [1008]) || getNutrient(n, [2047]) || getNutrient(n, [2048]) ||
    estimateCaloriesFromMacros(protein, carbs, fat);

  return {
    id: `usda:${f.fdcId ?? name.toLowerCase()}`,
    name,
    brand: f.brandName || f.brandOwner || 'USDA',
    barcode: cleanBarcode(f.gtinUpc) || undefined,
    source: 'usda',
    origin: 'usda',
    per100g: {
      calories: Math.round(energy),
      protein: Math.round(protein * 10) / 10,
      carbs: Math.round(carbs * 10) / 10,
      fat: Math.round(fat * 10) / 10,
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

    try {
      // Prioritize USDA Foundation & SR Legacy whole foods so generic items aren't drowned out by branded products
      const data = await fetchJson<{ foods?: UsdaFood[] }>(
        `${USDA_SEARCH_URL}?api_key=${usdaKey()}&query=${encodeURIComponent(
          q
        )}&pageSize=12&dataType=Foundation,SR%20Legacy`,
        { signal, timeoutMs: APP_CONFIG.api.searchTimeoutMs }
      );
      return (data?.foods ?? [])
        .map(mapUsdaFood)
        .filter((x): x is FoodItem => x !== null);
    } catch {
      return [];
    }
  },
};

/** "GRM" and "MLT" are the unit codes of trade data */
const UNIT: Record<string, string> = { grm: 'g', mlt: 'ml' };

/**
 * Branded-food GTIN lookup for codes of the US and Canada. The records hold the code with 11 to 14
 * digits and the search compares texts, so every written form is asked in the one request.
 * Without parentheses: the server answers about half of the requests with them with an error.
 */
export async function lookupUsdaProduct(barcode: string, signal?: AbortSignal): Promise<RetailProduct | null> {
  const code = cleanBarcode(barcode);
  const key = barcodeKey(expandUpcE(code) ?? code);
  const digits = key.replace(/^0+/, '');
  const forms = [...new Set([digits, ...[12, 13, 14].map((length) => digits.padStart(length, '0'))])];
  const data = await fetchJson<{ foods?: UsdaFood[] }>(
    `${USDA_SEARCH_URL}?api_key=${usdaKey()}&query=${encodeURIComponent(
      forms.map((form) => `gtinUpc:${form}`).join(' OR ')
    )}&pageSize=5&dataType=Branded`,
    { signal, timeoutMs: APP_CONFIG.api.lookupTimeoutMs }
  );
  const hit = (data?.foods ?? []).find((f) => barcodeKey(f.gtinUpc) === key);
  const food = hit ? mapUsdaFood(hit) : null;
  if (!hit || !food || !hasNutrition(food.per100g)) return null;
  const n = hit.foodNutrients;
  const unit = (hit.servingSizeUnit ?? 'g').toLowerCase();
  const grams = food.servings.find((s) => s.id === 'serving')?.grams;
  const vitaminDUnits = getNutrientOpt(n, [1110]);
  return {
    barcode: code,
    name: food.name,
    brand: food.brand,
    per100g: {
      ...food.per100g,
      // A missing value is 0 in a food record; here it must stay open for other sources
      calories: getNutrientOpt(n, [1008, 2047, 2048]) || food.per100g.calories, // labels round 4 kcal to 0
      protein: getNutrientOpt(n, [1003]),
      carbs: getNutrientOpt(n, [1005, 1050]),
      fat: getNutrientOpt(n, [1004, 1085]),
      fiber: getNutrientOpt(n, [1079]),
      vitaminD: food.per100g.vitaminD ?? (vitaminDUnits === undefined ? undefined : vitaminDUnits / 40),
    },
    servingGrams: grams,
    servingLabel: grams ? `1 serving (${grams}${UNIT[unit] ?? unit})` : undefined,
    source: 'usda',
    sourceId: String(hit.fdcId ?? key),
  };
}
