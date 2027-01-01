/**
 * Rami Levy online catalog: request shape and response parser (per-100g GS1 table).
 * Shared by the native app (direct call) and the Cloudflare Worker (`worker/`).
 */
import type { NutrientProfile } from '../types/nutrition';
import { amountOf, classifyLabel, parseAmount, tidyName, type RetailProduct } from './retailProduct';

export type { RetailProduct } from './retailProduct';

export const RAMI_LEVY_URL = 'https://www.rami-levy.co.il/api/catalog';
export const RAMI_LEVY_HEADERS = { 'content-type': 'application/json', accept: 'application/json' };
export const ramiLevyQuery = (barcode: string) => ({ q: barcode, store: '331', aggs: 0 });

interface CatalogField {
  col_label?: string;
  field_name?: string;
  value?: string | number;
  UOM?: string;
}

interface CatalogItem {
  barcode?: string | number;
  name?: string;
  gs?: {
    name?: string;
    BrandName?: string;
    Product_Description_English?: string;
    Serving_Size_Description?: string;
    Nutritional_Values?: { label?: string; fields?: CatalogField[] }[];
  } | null;
}

const columnLabel = (f: CatalogField) => `${f.col_label ?? ''} ${f.field_name ?? ''}`;
/** Dry food also lists 100 g of the cooked product; the log needs the product as it is sold */
const isPrepared = (f: CatalogField) => /מוכן|מבושל|לאחר|prepared|cooked/i.test(f.col_label ?? '');
const isPer100 = (f: CatalogField) => /100/.test(columnLabel(f)) && !isPrepared(f);
const isServing = (f: CatalogField) => /מנה|serving/i.test(f.col_label ?? '') && !/100/.test(f.col_label ?? '');

/** Picks the scanned product from a catalog response; without nutrition it keeps only the name. */
export function parseRamiLevy(data: unknown, barcode: string): RetailProduct | null {
  const list = (data as { data?: unknown } | null)?.data;
  if (!Array.isArray(list)) return null;
  const item = (list as CatalogItem[]).find((d) => String(d?.barcode) === String(Number(barcode)));
  if (!item) return null;

  const gs = item.gs ?? {};
  const per100g: Partial<NutrientProfile> = {};
  let servingRatio = 0;
  for (const row of gs.Nutritional_Values ?? []) {
    const label = String(row?.label ?? '');
    const key = classifyLabel(label);
    if (!key || per100g[key] !== undefined) continue;
    const fields = row.fields ?? [];
    const col100 = fields.find(isPer100);
    const value = amountOf(key, col100?.value, col100?.UOM);
    if (value === undefined) continue;
    per100g[key] = value;
    if (key === 'calories' && value > 0) {
      servingRatio = (parseAmount(fields.find(isServing)?.value) ?? 0) / value;
    }
  }

  // "15 גרם"; without it, the two energy columns give the weight of a serving
  const described = /גר|ג'|מ"?ל|^\D*\d+\D*$/.test(gs.Serving_Size_Description ?? '')
    ? parseAmount(gs.Serving_Size_Description)
    : undefined;
  const derived = servingRatio > 0.05 && servingRatio < 10 ? Math.round(servingRatio * 100) : undefined;
  const grams = described && described >= 5 && described <= 600 ? described : derived;
  const servingGrams = grams === 100 ? undefined : grams;
  const nameHe = tidyName(gs.name || item.name);
  const nameEn = tidyName(gs.Product_Description_English);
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
