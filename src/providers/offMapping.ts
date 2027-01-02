import { cleanBarcode } from '@/core/barcode';
import { hasNutrition } from '@/core/foodDb';
import { productToFood } from '@/core/productFood';
import type { RetailProduct } from '@/core/retailProduct';
import type { FoodItem } from '@/types/nutrition';

export interface OffProduct {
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

export const OFF_FIELDS = [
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

export const HEBREW_RE = /[\u0590-\u05FF]/;

function num(v: number | string | undefined): number | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * One Open Food Facts record with only the values it really lists. Tolerates partial community
 * entries: names in any language field, energy in kJ only, values per serving only, salt without
 * sodium. Returns null when there is neither a name nor nutrition.
 */
export function offToProduct(p: OffProduct): RetailProduct | null {
  const first = (...vals: (string | undefined)[]) =>
    vals.map((v) => (v ?? '').trim()).find((v) => v.length > 0) ?? '';
  const inHebrew = (v?: string) => (HEBREW_RE.test(v ?? '') ? v : undefined);
  const inOther = (v?: string) => (HEBREW_RE.test(v ?? '') ? undefined : v);

  // The search API returns brands as a language-tagged array, the product API as a string
  const rawBrand = Array.isArray(p.brands) ? p.brands[0] : p.brands?.split(',')[0];
  const brand = rawBrand?.replace(/^[a-z]{2}:/i, '').trim() || undefined;
  const nameHe = first(p.product_name_he, p.generic_name_he, inHebrew(p.product_name));
  const latin = first(
    p.product_name_en,
    inOther(p.product_name),
    p.generic_name_en,
    inOther(p.generic_name),
    p.abbreviated_product_name
  );
  const name = latin || nameHe || first(p.product_name, p.generic_name);

  const n = p.nutriments ?? {};
  const servingQty = Math.round((num(p.serving_quantity) ?? 0) * 10) / 10;
  // Per-100g value, falling back to the per-serving value scaled by serving weight
  const per100 = (key: string): number | undefined => {
    const direct = num(n[`${key}_100g`]);
    if (direct !== undefined) return direct;
    const perServing = num(n[`${key}_serving`]);
    return perServing !== undefined && servingQty > 0 ? (perServing * 100) / servingQty : undefined;
  };
  const scaled = (key: string, scale: number): number | undefined => {
    const v = per100(key);
    return v === undefined ? undefined : v * scale;
  };
  const kj = per100('energy-kj') ?? per100('energy');
  const values: RetailProduct['per100g'] = {
    calories: per100('energy-kcal') ?? (kj === undefined ? undefined : kj / 4.184),
    protein: per100('proteins'),
    carbs: per100('carbohydrates'),
    fat: per100('fat'),
    fiber: per100('fiber'),
    sugar: per100('sugars'),
    addedSugar: per100('added-sugars'),
    saturatedFat: per100('saturated-fat'),
    monounsaturatedFat: per100('monounsaturated-fat'),
    polyunsaturatedFat: per100('polyunsaturated-fat'),
    transFat: per100('trans-fat'),
    alcohol: scaled('alcohol', 0.789), // listed in % of volume
    cholesterol: scaled('cholesterol', 1000),
    sodium: scaled('sodium', 1000) ?? scaled('salt', 400),
    potassium: scaled('potassium', 1000),
    calcium: scaled('calcium', 1000),
    iron: scaled('iron', 1000),
    magnesium: scaled('magnesium', 1000),
    zinc: scaled('zinc', 1000),
    vitaminC: scaled('vitamin-c', 1000),
    vitaminA: scaled('vitamin-a', 1e6),
    vitaminD: scaled('vitamin-d', 1e6),
    vitaminB12: scaled('vitamin-b12', 1e6),
    folate: scaled('vitamin-b9', 1e6) ?? scaled('folates', 1e6),
    caffeine: scaled('caffeine', 1000),
  };
  const per100g = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined));
  if (!name && Object.keys(per100g).length === 0) return null;

  // "27.700000762939453g" happens in converted records
  const servingText = p.serving_size?.replace(/\d+[.,]\d{2,}/g, (v) => String(Math.round(parseFloat(v.replace(',', '.')) * 10) / 10));
  const usesServing = servingQty > 0 && servingQty !== 100;
  return {
    barcode: cleanBarcode(p.code),
    name: name || undefined,
    nameHe: nameHe || undefined,
    brand,
    per100g,
    polyols: per100('polyols'),
    servingGrams: usesServing ? servingQty : undefined,
    servingLabel: usesServing ? `1 serving (${servingText || `${servingQty}g`})` : undefined,
    source: 'off',
  };
}

/**
 * The same record as a food. A name without nutrition is flagged `incomplete` (never a 0 kcal
 * "hit") so the caller can ask the user to complete it.
 */
export function mapOffProduct(p: OffProduct): FoodItem | null {
  const product = offToProduct(p);
  if (!product?.name) return null;
  const food = productToFood(product, product.barcode || product.name.toLowerCase().replace(/\s+/g, '-'));
  return {
    ...food,
    barcode: product.barcode || undefined,
    incomplete: hasNutrition(food.per100g) ? undefined : true,
  };
}
