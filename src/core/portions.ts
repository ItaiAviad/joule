import { scaleNutrients } from './nutrition';
import { MEASUREMENT_UNITS, toGrams } from './units';
import type {
  FoodItem,
  FoodLogEntry,
  LastPortion,
  NutrientProfile,
  RecipeIngredient,
} from '@/types/nutrition';

const STANDARD_LABEL = /^([\d.]+)\s*(g|ml|oz|lb|tbsp|tsp|cup)$/i;
const is100Label = (label: string) => /^100\s*(g|ml)$/i.test(label.trim());

const WEIGHT = /\(?\s*([\d.]+)\s*(ml|מ[״"]?ל|g|gr|grams?|גרם|גר['׳]?|ג['׳])(?![\p{L}\d])\s*\)?/giu;
/** Words that only say "one portion": they tell the user nothing */
const GENERIC = /(?<!\p{L})(servings?|srv|portions?|מנה|מנות)(?!\p{L})/giu;

/**
 * What a serving label says, whatever its source wrote: "1 srv (1 portion (30g))" is a portion
 * without a name, "2 × 1 slice (30g)" is two of "slice".
 */
function readServing(label: string): { count: number; name: string; unit: 'g' | 'ml' } {
  const text = label.trim();
  const times = /^([\d.]+)\s*(?:[×x]\s*|(?=(?:srv|servings?|portions?)\b))/i.exec(text);
  const weight = [...text.matchAll(WEIGHT)].pop();
  const clean = (part: string) =>
    part
      .replace(GENERIC, ' ')
      .replace(/[()[\]·•≈*×|,;:]+/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[\s/\-–]+|[\s/\-–]+$/g, '')
      // "1 slice" is "slice"; "1 1/2 cups" and "2 eggs" keep their number
      .replace(/^(1 )+(?=[^\d½¼¾])/, '')
      .replace(/^[\d.\s]+$/, '');
  // "מנה / 1 slice" gives the same portion in two languages: the first one that says something
  const name =
    (times ? text.slice(times[0].length) : text)
      .replace(WEIGHT, ' ')
      .split(/\s[/|]\s|^[/|]|[/|]$/)
      .map(clean)
      .find(Boolean) ?? '';
  return { count: Number(times?.[1]) || 1, name, unit: /^(ml|מ)/i.test(weight?.[2] ?? '') ? 'ml' : 'g' };
}

const round1 = (n: number) => Math.round(n * 10) / 10;
/** Half a gram says something in a pinch of salt, not in a slice of bread */
const shownGrams = (n: number) => (n < 10 ? round1(n) : Math.round(n));

/**
 * The short text of a portion, with the weight of all of it: "150g", "2 tbsp · 30g",
 * "slice · 30g", "2 × slice · 60g". A portion without a name is only its weight: "30g", "2 × 30g".
 */
export function portionText(label: string, grams: number): string {
  if (!(grams > 0) || STANDARD_LABEL.test(label.trim())) {
    return grams > 0 && !/\d\s*(g|ml)$/i.test(label.trim()) ? `${label} · ${shownGrams(grams)}g` : label;
  }
  const { count, name, unit } = readServing(label);
  const times = count === 1 ? '' : `${count} × `;
  return name ? `${times}${name} · ${shownGrams(grams)}${unit}` : `${times}${shownGrams(grams / count)}${unit}`;
}

/** The longest portion text that fits beside the numbers of a food row, also on a small phone */
const SHORT = 14;
/** Like `portionText` for a narrow place: the full text, else its amount, else its weight. Never cut. */
export function portionShort(label: string, grams: number): string {
  const full = portionText(label, grams);
  const parts = full.split(' · ');
  return [full, parts[0]!, parts.at(-1)!].find((t) => t.length <= SHORT) ?? `${shownGrams(grams)}g`;
}

/** One choice in the amount + unit field */
export interface PortionUnit {
  /** Same format as `LastPortion.unitKey` */
  key: string;
  label: string;
  gramsPerUnit: number;
  kind: 'standard' | 'serving';
}

const STANDARD_UNITS: PortionUnit[] = MEASUREMENT_UNITS.map((u) => ({
  key: `std:${u.id}`,
  label: u.label,
  gramsPerUnit: u.gramsPerUnit,
  kind: 'standard',
}));

/** Unit name beside its amount, which already shows the weight: "slice · 30g" -> "slice" */
export const unitName = (unit: PortionUnit): string => unit.label.replace(/ · [\d.]+(g|ml)$/, '');

const servingUnitLabel = (label: string, grams: number): string => {
  const { name, unit } = readServing(label);
  return `${name || 'serving'} · ${shownGrams(grams)}${unit}`;
};

/** Every unit a food can be measured in: grams, its own servings, then the other standard units. */
export function portionUnits(food?: FoodItem | null): PortionUnit[] {
  const servings: PortionUnit[] = (food?.servings ?? [])
    .filter((s) => !is100Label(s.label) && s.grams > 0)
    .map((s) => ({ key: `srv:${s.id}`, label: servingUnitLabel(s.label, s.grams), gramsPerUnit: s.grams, kind: 'serving' }));
  return [STANDARD_UNITS[0]!, ...servings, ...STANDARD_UNITS.slice(1)];
}

export function makePortion(amount: number, unit: PortionUnit): LastPortion {
  const grams = round1(toGrams(amount, unit.gramsPerUnit));
  const weight = unit.key === 'std:g' || unit.key === 'std:ml';
  return {
    amount,
    unitKey: unit.key,
    grams,
    label:
      unit.kind === 'serving'
        ? portionText(`${amount} × ${unit.label}`, grams)
        : `${amount}${weight ? '' : ' '}${unit.label}`,
  };
}

const gramsPortion = (grams: number): LastPortion => ({
  amount: grams,
  unitKey: 'std:g',
  grams,
  label: `${grams}g`,
});

const servingName = (label: string) => readServing(label).name;

/** The amount and unit of a logged entry, or null for a quick add without grams. */
export function entryPortion(entry: FoodLogEntry): LastPortion | null {
  const { grams, quantity, servingLabel: label, unitKey } = entry;
  if (!(grams > 0)) return null;
  if (unitKey) return { amount: quantity, unitKey, grams, label };
  // Entries from before `unitKey` name the unit only in their label
  const std = STANDARD_LABEL.exec(label.trim());
  if (std) return { amount: Number(std[1]), unitKey: `std:${std[2]!.toLowerCase()}`, grams, label };
  return { amount: quantity, unitKey: `lbl:${servingName(label)}`, grams, label };
}

/**
 * The portion to offer for a food: the last amount and unit it was logged with, else one
 * serving, else 100 g. A remembered serving that no longer exists on the food falls back to grams.
 */
export function resolveQuickPortion(food: FoodItem, last?: LastPortion | null): LastPortion {
  const units = portionUnits(food);
  if (last && last.grams > 0) {
    if (last.unitKey.startsWith('std:')) return last;
    const unit =
      units.find((u) => u.key === last.unitKey) ??
      units.find((u) => u.kind === 'serving' && servingName(u.label) === servingName(last.label));
    return unit ? makePortion(last.amount, unit) : gramsPortion(last.grams);
  }
  const first = food.servings.find((s) => s.isDefault && !is100Label(s.label) && s.grams > 0);
  const serving = units.find((u) => (first ? u.key === `srv:${first.id}` : u.kind === 'serving'));
  return serving ? makePortion(1, serving) : gramsPortion(100);
}

/**
 * Last portion of every food ever logged. Remembered portions win; foods without one use
 * the amount and unit of their most recently added log entry.
 */
export function lastPortionsByFood(
  foodLogs: FoodLogEntry[],
  remembered: Record<string, LastPortion>
): Record<string, LastPortion> {
  const newest = new Map<string, FoodLogEntry>();
  for (const log of foodLogs) {
    if (!(log.grams > 0) || remembered[log.foodId]) continue;
    const seen = newest.get(log.foodId);
    if (!seen || log.createdAt > seen.createdAt) newest.set(log.foodId, log);
  }
  const result = { ...remembered };
  for (const [id, log] of newest) result[id] = entryPortion(log)!;
  return result;
}

/** Nutrients per 100 g, worked back from what was logged. */
export function entryPer100g(entry: FoodLogEntry): NutrientProfile {
  const factor = 100 / (entry.grams > 0 ? entry.grams : 1);
  const out = {} as NutrientProfile;
  for (const [key, value] of Object.entries(entry.nutrients) as [keyof NutrientProfile, number | undefined][]) {
    if (value === undefined) continue;
    out[key] = key === 'calories' ? Math.round(value * factor) : Math.round(value * factor * 10) / 10;
  }
  return out;
}

/** Turn logged foods into recipe ingredients that keep their amount and unit. */
export function entriesToIngredients(
  entries: FoodLogEntry[],
  findFood: (id: string) => FoodItem | undefined
): RecipeIngredient[] {
  return entries.map((e) => ({
    id: `ing_${e.id}`,
    foodId: e.foodId,
    foodName: e.foodName,
    foodNameHe: e.foodNameHe,
    // A quick add has calories but no weight: 1 g keeps its calories and barely changes the recipe's weight
    grams: e.grams > 0 ? e.grams : 1,
    per100g: (e.grams > 0 && findFood(e.foodId)?.per100g) || entryPer100g(e),
    portion: entryPortion(e) ?? undefined,
  }));
}

/** Build a log entry for a food and portion at a given time. */
export function buildLogEntry(
  food: FoodItem,
  portion: LastPortion,
  when: { date: string; hour: number; minute: number }
): FoodLogEntry {
  return {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    date: when.date,
    hour: when.hour,
    minute: when.minute,
    foodId: food.id,
    foodName: food.name,
    foodNameHe: food.isCustom ? undefined : food.nameHe,
    brand: food.brand,
    barcode: food.barcode,
    source: food.source,
    servingLabel: portion.label,
    quantity: portion.amount,
    unitKey: portion.unitKey,
    grams: portion.grams,
    nutrients: scaleNutrients(food.per100g, portion.grams),
    createdAt: new Date().toISOString(),
  };
}
