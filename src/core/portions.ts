import { scaleNutrients } from './nutrition';
import { MEASUREMENT_UNITS, toGrams } from './units';
import type {
  FoodItem,
  FoodLogEntry,
  LastPortion,
  NutrientProfile,
  RecipeIngredient,
} from '@/types/nutrition';

const is100Label = (label: string) => /^100\s*(g|ml)$/i.test(label.trim());

/** "1 serving (80g)" -> "1 srv (80g)", "2 × 1 egg" -> "2 × egg": long labels cut off the food name */
export const shortServing = (label: string): string =>
  label.replace(/\bservings?\b/i, 'srv').replace(/ × 1 (?=\D)/, ' × ');

/** Human label for a logged portion, e.g. "150g", "2 tbsp", "2 × slice (30g)". */
export function portionLabel(
  amount: number,
  unit: { kind: 'standard'; id: string; label: string } | { kind: 'serving'; label: string }
): string {
  if (unit.kind === 'standard') {
    return unit.id === 'g' || unit.id === 'ml' ? `${amount}${unit.label}` : `${amount} ${unit.label}`;
  }
  if (amount === 1) return unit.label;
  // "2 srv (160g)" instead of "2 × 1 srv (80g)"
  const srv = /^1 srv \(([\d.]+)\s*(g|ml)\)$/.exec(unit.label);
  return srv
    ? `${amount} srv (${Math.round(amount * Number(srv[1]) * 10) / 10}${srv[2]})`
    : shortServing(`${amount} × ${unit.label}`);
}

/** "1 tsp · 5g"; the grams are left out when the label already names a weight */
export function portionText(label: string, grams: number): string {
  const text = shortServing(label);
  return grams > 0 && !/\d\s*g\b/.test(text) ? `${text} · ${Math.round(grams * 10) / 10}g` : text;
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

/** Unit name beside its amount, which already shows the weight: "1 slice (30g)" -> "slice" */
export const unitName = (unit: PortionUnit): string =>
  unit.label.replace(/^1 (?=\D)/, '').replace(/\s*\([\d.]+\s*(?:g|ml)\)$/i, '') || unit.label;

/** Every unit a food can be measured in: grams, its own servings, then the other standard units. */
export function portionUnits(food?: FoodItem | null): PortionUnit[] {
  const servings: PortionUnit[] = (food?.servings ?? [])
    .filter((s) => !is100Label(s.label) && s.grams > 0)
    .map((s) => ({ key: `srv:${s.id}`, label: shortServing(s.label), gramsPerUnit: s.grams, kind: 'serving' }));
  return [STANDARD_UNITS[0]!, ...servings, ...STANDARD_UNITS.slice(1)];
}

export function makePortion(amount: number, unit: PortionUnit): LastPortion {
  return {
    amount,
    unitKey: unit.key,
    grams: Math.round(toGrams(amount, unit.gramsPerUnit) * 10) / 10,
    label: portionLabel(
      amount,
      unit.kind === 'standard'
        ? { kind: 'standard', id: unit.key.slice(4), label: unit.label }
        : { kind: 'serving', label: unit.label }
    ),
  };
}

const gramsPortion = (grams: number): LastPortion => ({
  amount: grams,
  unitKey: 'std:g',
  grams,
  label: `${grams}g`,
});

const STANDARD_LABEL = /^([\d.]+)\s*(g|ml|oz|lb|tbsp|tsp|cup)$/i;
/** "2 × slice (30g)", "1 slice (30g)" -> "slice (30g)" */
const servingName = (label: string) => shortServing(label).replace(/^[\d.]+ × /, '').replace(/^1 (?=\D)/, '');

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
