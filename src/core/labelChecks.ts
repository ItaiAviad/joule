/**
 * Cross-checks between the values of one nutrition label. A misread number is replaced only when
 * another reading of the same digits ("75" -> "7.5", "89" -> "8" g) fits what the label itself
 * says elsewhere: the other column, the energy, or the parent nutrient. Nothing is made up.
 */
import type { LabelField } from '@/core/labelParser';

export interface Reading {
  value: number;
  /** The same row in the other column (per serving next to per 100 g) */
  other?: number;
}

type Readings = Partial<Record<LabelField, Reading>>;
type Values = Partial<Record<LabelField, number>>;

const GRAM_FIELDS = ['protein', 'carbs', 'fat', 'fiber', 'sugar', 'addedSugar', 'saturatedFat', 'transFat'] as const;
const PARENTS = [
  ['saturatedFat', 'fat'],
  ['transFat', 'fat'],
  ['sugar', 'carbs'],
  ['addedSugar', 'sugar'],
] as const;

/** Other readings of the same digits: a lost decimal point, or a "g" read as a last 9. */
export function otherReadings(value: number): number[] {
  const text = String(value);
  const out: number[] = [];
  if (text.length > 1 && text.endsWith('9')) out.push(Number(text.slice(0, -1)));
  // Labels print one or two decimals
  if (/^[1-9]\d+$/.test(text)) for (let i = text.length - 1; i > Math.max(0, text.length - 3); i--) out.push(Number(`${text.slice(0, i)}.${text.slice(i)}`));
  return out;
}

/**
 * "12.59" -> 12.5 and "39" -> 3: the "g" of a label that prints its units, read as a digit.
 * `decimals` is how many the amounts with a unit have.
 */
export function withoutUnit(value: number, decimals: number): number {
  const text = String(value);
  const extra = (text.split('.')[1] ?? '').length > Math.max(1, decimals);
  return extra || /^\d+9$/.test(text) ? Number(text.slice(0, -1)) : value;
}

/** Amounts that US labels call 100% of a day: the present list, then the one before 2020 */
const DAILY: Partial<Record<LabelField, number[]>> = {
  fat: [78, 65],
  saturatedFat: [20],
  cholesterol: [300],
  sodium: [2300, 2400],
  carbs: [275, 300],
  fiber: [28, 25],
  addedSugar: [50],
  protein: [50],
  calcium: [1300, 1000],
  iron: [18],
  potassium: [4700, 3500],
};

/** The reading of `value` that fits the percentage printed beside it, when exactly one does. */
export function fitDailyValue(field: LabelField, value: number, percent: number | undefined): number {
  const days = DAILY[field];
  if (!days || percent === undefined || percent > 200) return value;
  // Both numbers are rounded on the label
  const fits = (v: number) => days.some((day) => Math.abs((v / day) * 100 - percent) <= 0.6 + (v < 5 ? 0.3 : 0.55) * (100 / day) * (day > 200 ? 5 : 1));
  if (fits(value)) return value;
  const text = String(value);
  const others = [...otherReadings(value), ...(text.length > 1 ? [Number(text.slice(0, -1)), Number(text.slice(1))] : [])];
  return only([...new Set(others)].filter(fits)) ?? value;
}

const only = <T>(list: T[]): T | undefined => (list.length === 1 ? list[0] : undefined);

/** Rows with two columns all have the same ratio: the one that has not is misread. */
function settleColumns(readings: Readings, values: Values) {
  const ratios = Object.values(readings)
    .filter((r) => r.other && r.value)
    .map((r) => r.other! / r.value)
    .sort((a, b) => a - b);
  if (ratios.length < 4) return;
  const ratio = ratios[ratios.length >> 1]!;
  if (ratios.filter((r) => Math.abs(r / ratio - 1) < 0.15).length < ratios.length / 2) return;
  for (const field of GRAM_FIELDS) {
    const { value, other } = readings[field] ?? {};
    if (!value || !other) continue;
    // Small amounts are rounded to 0.1 in both columns
    const fits = (v: number) => Math.abs(v * ratio - other) <= 0.06 * (1 + ratio) + other * 0.08;
    if (fits(value)) continue;
    const match = only(otherReadings(value).filter(fits));
    if (match !== undefined) values[field] = match;
  }
}

/** Energy is about 4 kcal per gram of protein and carbs and 9 per gram of fat. */
function settleEnergy(values: Values, limit: number) {
  const { calories, protein, carbs, fat } = values;
  if (!calories || protein === undefined || carbs === undefined || fat === undefined) return;
  const miss = (p: number, c: number, f: number) => Math.abs(p * 4 + c * 4 + f * 9 - calories);
  if (miss(protein, carbs, fat) <= Math.max(15, calories * 0.25)) return;
  const options = (v: number) => [v, ...otherReadings(v)].filter((n) => n <= limit);
  const fits: [number, number, number][] = [];
  for (const p of options(protein))
    for (const c of options(carbs))
      for (const f of options(fat)) if (p + c + f <= limit * 1.05 && miss(p, c, f) <= Math.max(6, calories * 0.06)) fits.push([p, c, f]);
  const fit = only(fits);
  if (fit) [values.protein, values.carbs, values.fat] = fit;
}

/** Settles the readings of a label that describes `amount` grams of food (unknown for some servings). */
export function settleReadings(readings: Readings, amount?: number): Values {
  const values: Values = {};
  for (const [field, reading] of Object.entries(readings) as [LabelField, Reading][]) values[field] = reading.value;
  const limit = amount ?? Infinity;
  settleColumns(readings, values);
  settleEnergy(values, limit);
  for (const field of GRAM_FIELDS) {
    const value = values[field];
    if (value === undefined || value <= limit) continue;
    // More grams than the food weighs: only a "g" read as 9 explains it, else leave it out
    const fixed = String(value).endsWith('9') ? Number(String(value).slice(0, -1)) : Infinity;
    if (fixed <= limit) values[field] = fixed;
    else delete values[field];
  }
  for (const [child, parent] of PARENTS) {
    const [part, whole] = [values[child], values[parent]];
    if (part === undefined || whole === undefined || part <= whole * 1.05 + 0.5) continue;
    const smaller = otherReadings(part).filter((v) => v <= whole);
    const fixed = only(smaller.filter((v) => String(v) === v.toFixed(1))) ?? only(smaller);
    if (fixed !== undefined) values[child] = fixed;
    else delete values[child];
  }
  return values;
}
