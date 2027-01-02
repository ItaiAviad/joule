import type { NutrientProfile } from '../types/nutrition';

/** One product as one source describes it. Values that the source does not list stay undefined. */
export interface RetailProduct {
  barcode: string;
  /** English or other Latin name; the Hebrew one when there is no other */
  name?: string;
  nameHe?: string;
  brand?: string;
  /** Nutrients per 100 g/ml (kcal, grams; mg for sodium, cholesterol and minerals) */
  per100g: Partial<NutrientProfile>;
  /** Sugar alcohols in 100 g, only to check the energy */
  polyols?: number;
  servingGrams?: number;
  servingLabel?: string;
  /** Where it comes from, such as "rami-levy" */
  source?: string;
  /** Record id at the source, kept in the food id */
  sourceId?: string;
}

type Key = keyof NutrientProfile;

/**
 * Rows that name a main nutrient but hold only a part of it: teaspoons of sugar "of all carbs",
 * lactose, one single fatty acid, soluble fiber. Taken for the nutrient they gave bread 1 g of carbs.
 */
const PART_ROW =
  /כפיות|כפית|teaspoon|לקטוז|lactose|חומצת שומן|אומגה|omega|חומצות אורגניות|מסיסים|soluble|מטבולית/i;

export const isPolyolRow = (label: string) => /רב[\s-]*כהל|polyol/i.test(label);

/** Hebrew / English nutrition row labels -> nutrient keys (specific rows first). */
const LABEL_RULES: [Key, RegExp, RegExp?][] = [
  ['monounsaturatedFat', /חד[\s-]*בלתי|monounsat/i],
  ['polyunsaturatedFat', /רב[\s-]*בלתי|polyunsat/i],
  ['saturatedFat', /רווי|saturat/i],
  ['transFat', /טרנס|טראנס|trans/i],
  ['cholesterol', /כולסטרול|cholesterol/i],
  ['addedSugar', /סוכר.*מוסף|סוכר.*מוספים|added sugar/i],
  ['sugar', /סוכר|sugar/i, /כהל|polyol|alcohol/i],
  ['alcohol', /אלכוהול|alcohol/i, /סוכר|sugar/i],
  ['carbs', /פחמימ|carbohydrate/i],
  ['fiber', /סיבים|fib(?:er|re)/i],
  ['protein', /חלבון|חלבונ|protein/i],
  ['fat', /שומנ|שומן|fat/i],
  ['sodium', /נתרן|sodium/i],
  ['calcium', /סידן|calcium/i],
  ['potassium', /אשלגן|potassium/i],
  ['iron', /ברזל|iron/i],
  ['magnesium', /מגנזיום|magnesium/i],
  ['zinc', /אבץ|zinc/i],
  ['folate', /פולית|folate|folic/i],
  ['vitaminB12', /B\s?12/i],
  ['vitaminA', /(ויטמין|vitamin)\P{L}*A(?!\p{L})/iu],
  ['vitaminC', /(ויטמין|vitamin)\P{L}*C(?!\p{L})/iu],
  ['vitaminD', /(ויטמין|vitamin)\P{L}*D(?!\p{L})/iu],
  ['caffeine', /קפאין|caffeine/i],
  ['calories', /קלוריות|אנרגיה|energy|calories/i, /ג.?אול|joule|\bkj\b/i],
];

const MILLIGRAMS = new Set<Key>(['cholesterol', 'sodium', 'calcium', 'potassium', 'iron', 'caffeine']);

/**
 * A catalog name without its logistics: "Cottage cup 250 gr 5%" -> "Cottage cup 5%",
 * "OSEM Pasta Italy12x500g IL" -> "Osem Pasta Italy".
 */
export function tidyName(raw: string | undefined): string {
  let name = (raw ?? '').replace(/\s+/g, ' ').trim();
  const shorter = name
    .replace(/\(?\d+\s*[x*×]\s*\d+(?:[.,]\d+)?\s*(?:grams?|gr|g|ml|l|גרם|גר|ג)?(?![a-zא-ת])\)?/gi, ' ')
    .replace(/(?<![\d.,])\d+(?:[.,]\d+)?\s*(?:grams?|gr|g|kg|ml|lt|ltr|גרם|גר'?|ג'?|ק"ג|קג|מ"ל|מל|ליטר)(?![a-zא-ת%])/gi, ' ')
    .replace(/\s(?:IL|MP)\s*$/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,\-–]+|[\s,\-–]+$/g, '');
  if (/\p{L}{2,}/u.test(shorter)) name = shorter;
  // Shouting capitals become normal words; short ones can be a brand or a unit
  return /[a-z]/.test(name) || !/[A-Z]{5,}/.test(name)
    ? name
    : name.replace(/[A-Z]{3,}/g, (word) => word[0] + word.slice(1).toLowerCase());
}

export function classifyLabel(label: string): Key | null {
  if (PART_ROW.test(label)) return null;
  for (const [key, match, reject] of LABEL_RULES) {
    if (match.test(label) && !reject?.test(label)) return key;
  }
  return null;
}

/** "4.95" -> 4.95, "L 0.5" / "פחות מ-0.5" (less than) -> 0, garbage -> undefined */
export function parseAmount(raw: unknown): number | undefined {
  const text = String(raw ?? '').trim();
  if (!text) return undefined;
  if (/^(l\b|<|פחות)/i.test(text)) return 0;
  const m = /(\d+(?:[.,]\d+)?)/.exec(text);
  return m ? Number(m[1]!.replace(',', '.')) : undefined;
}

/** The amount in the app's unit: a mineral that is listed in grams becomes milligrams. */
export function amountOf(key: Key, raw: unknown, unit = ''): number | undefined {
  const value = parseAmount(raw);
  if (value === undefined || !MILLIGRAMS.has(key)) return value;
  return /^\s*(גרם|ג'?|gr?|gram)\s*$/i.test(unit) ? value * 1000 : value;
}
