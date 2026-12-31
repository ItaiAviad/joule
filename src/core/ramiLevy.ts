/**
 * Rami Levy online catalog: request shape and response parser (per-100g GS1 table).
 * Shared by the native app (direct call) and the Cloudflare Worker (`worker/`).
 */
import type { NutrientProfile } from '../types/nutrition';

/** Normalized retail product, independent of the catalog it came from. */
export interface RetailProduct {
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

export const RAMI_LEVY_URL = 'https://www.rami-levy.co.il/api/catalog';
export const RAMI_LEVY_HEADERS = { 'content-type': 'application/json', accept: 'application/json' };
export const ramiLevyQuery = (barcode: string) => ({ q: barcode, store: '331', aggs: 1 });

type RowKey = keyof NutrientProfile;

interface CatalogField {
  col_label?: string;
  field_name?: string;
  value?: string | number;
}

interface CatalogItem {
  barcode?: string | number;
  name?: string;
  gs?: {
    name?: string;
    BrandName?: string;
    Product_Description_English?: string;
    Nutritional_Values?: { label?: string; fields?: CatalogField[] }[];
  } | null;
}

/** Hebrew / English nutrition row labels -> nutrient keys (specific rows first). */
const LABEL_RULES: [RowKey, RegExp, RegExp?][] = [
  ['saturatedFat', /רווי|saturat/i],
  ['transFat', /טרנס|טראנס|trans/i],
  ['cholesterol', /כולסטרול|cholesterol/i],
  ['sugar', /סוכר|sugar/i, /כפיות|כפית|teaspoon/i],
  ['carbs', /פחמימ|carbohydrate/i],
  ['fiber', /סיבים|fib(?:er|re)/i],
  ['protein', /חלבונ|חלבון|protein/i],
  ['fat', /שומנ|שומן|fat/i],
  ['sodium', /נתרן|sodium/i],
  ['calcium', /סידן|calcium/i],
  ['potassium', /אשלגן|potassium/i],
  ['iron', /ברזל|iron/i],
  ['calories', /קלוריות|אנרגיה|energy|calories/i],
];

function classifyLabel(label: string): RowKey | null {
  for (const [key, match, reject] of LABEL_RULES) {
    if (match.test(label) && !reject?.test(label)) return key;
  }
  return null;
}

/** "4.95" -> 4.95, "L 0.5" / "פחות מ-0.5" (less than) -> 0, garbage -> undefined */
function parseValue(raw: unknown): number | undefined {
  const text = String(raw ?? '').trim();
  if (!text) return undefined;
  if (/^(l\b|<|פחות)/i.test(text)) return 0;
  const m = /(\d+(?:[.,]\d+)?)/.exec(text);
  return m ? Number(m[1]!.replace(',', '.')) : undefined;
}

/** Picks the scanned product from a catalog response; null when absent or without nutrition. */
export function parseRamiLevy(data: unknown, barcode: string): RetailProduct | null {
  const list = (data as { data?: unknown } | null)?.data;
  if (!Array.isArray(list)) return null;
  const item = (list as CatalogItem[]).find((d) => String(d?.barcode) === String(Number(barcode)));
  if (!item) return null;

  const gs = item.gs ?? {};
  const per100g: Partial<NutrientProfile> = {};
  let servingRatio: number | undefined;
  for (const row of gs.Nutritional_Values ?? []) {
    const key = classifyLabel(String(row?.label ?? ''));
    if (!key || per100g[key] !== undefined) continue;
    const fields = row.fields ?? [];
    const col100 = fields.find((f) => /100/.test(`${f.col_label ?? ''}${f.field_name ?? ''}`));
    const value = parseValue(col100?.value);
    if (value === undefined) continue;
    per100g[key] = value;
    // Serving weight is not listed directly; derive it from the two energy columns
    if (key === 'calories' && value > 0) {
      const perServing = parseValue(fields.find((f) => f !== col100)?.value);
      if (perServing && perServing > 0) servingRatio = perServing / value;
    }
  }
  if (per100g.calories === undefined && per100g.protein === undefined) return null;

  const servingGrams =
    servingRatio && servingRatio > 0.05 && servingRatio < 10 && Math.abs(servingRatio - 1) > 0.01
      ? Math.round(servingRatio * 100)
      : undefined;
  const nameHe = String(gs.name || item.name || '').trim();
  const nameEn = String(gs.Product_Description_English || '').trim();
  return {
    barcode,
    name: nameEn || nameHe,
    nameHe: nameHe || undefined,
    brand: String(gs.BrandName || '').trim() || undefined,
    per100g,
    servingGrams,
    servingLabel: servingGrams ? `1 serving (${servingGrams}g)` : undefined,
    source: 'rami-levy',
  };
}
