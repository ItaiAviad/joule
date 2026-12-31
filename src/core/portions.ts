import { scaleNutrients } from './nutrition';
import type { FoodItem, FoodLogEntry, LastPortion } from '@/types/nutrition';

const is100Label = (label: string) => /^100\s*(g|ml)$/i.test(label.trim());

/** Human label for a logged portion, e.g. "150g", "2 tbsp", "2 × 1 slice (30g)". */
export function portionLabel(
  amount: number,
  unit: { kind: 'standard'; id: string; label: string } | { kind: 'serving'; label: string }
): string {
  if (unit.kind === 'standard') {
    return unit.id === 'g' || unit.id === 'ml' ? `${amount}${unit.label}` : `${amount} ${unit.label}`;
  }
  return amount === 1 ? unit.label : `${amount} × ${unit.label}`;
}

/**
 * The portion to use when logging a food without opening the portion picker:
 * the last portion it was logged with, else its default serving, else 100 g.
 * A remembered serving that no longer exists on the food falls back to grams.
 */
export function resolveQuickPortion(food: FoodItem, last?: LastPortion): LastPortion {
  if (last && last.grams > 0) {
    if (last.unitKey.startsWith('srv:')) {
      const id = last.unitKey.slice(4);
      const serving = food.servings.find((s) => s.id === id);
      if (serving && serving.grams > 0) {
        return {
          amount: last.amount,
          unitKey: last.unitKey,
          grams: Math.round(last.amount * serving.grams * 10) / 10,
          label: portionLabel(last.amount, { kind: 'serving', label: serving.label }),
        };
      }
      return { amount: last.grams, unitKey: 'std:g', grams: last.grams, label: `${last.grams}g` };
    }
    return last;
  }
  const serving = food.servings.find((s) => s.isDefault && !is100Label(s.label) && s.grams > 0);
  if (serving) {
    return { amount: 1, unitKey: `srv:${serving.id}`, grams: serving.grams, label: serving.label };
  }
  return { amount: 100, unitKey: 'std:g', grams: 100, label: '100g' };
}

/**
 * Last portion of every food ever logged. Remembered portions win because they keep the
 * unit; foods without one use the grams of their most recently added log entry.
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
  for (const [id, { grams }] of newest) {
    result[id] = { amount: grams, unitKey: 'std:g', grams, label: `${grams}g` };
  }
  return result;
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
    foodNameHe: food.nameHe,
    brand: food.brand,
    barcode: food.barcode,
    source: food.source,
    servingLabel: portion.label,
    quantity: portion.amount,
    grams: portion.grams,
    nutrients: scaleNutrients(food.per100g, portion.grams),
    createdAt: new Date().toISOString(),
  };
}
