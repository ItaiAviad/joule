import { describe, expect, it } from 'vitest';
import { buildLogEntry, lastPortionsByFood, portionLabel, resolveQuickPortion } from '@/core/portions';
import type { FoodItem } from '@/types/nutrition';

const bread: FoodItem = {
  id: 'seed:bread',
  name: 'Bread',
  source: 'binat',
  per100g: { calories: 250, protein: 9, carbs: 48, fat: 3, fiber: 4 },
  servings: [
    { id: 'slice', label: '1 slice (30g)', grams: 30, isDefault: true },
    { id: '100g', label: '100g', grams: 100 },
  ],
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('portions', () => {
  it('formats portion labels', () => {
    expect(portionLabel(150, { kind: 'standard', id: 'g', label: 'g' })).toBe('150g');
    expect(portionLabel(2, { kind: 'standard', id: 'tbsp', label: 'tbsp' })).toBe('2 tbsp');
    expect(portionLabel(1, { kind: 'serving', label: '1 slice (30g)' })).toBe('1 slice (30g)');
    expect(portionLabel(2, { kind: 'serving', label: '1 slice (30g)' })).toBe('2 × 1 slice (30g)');
  });

  it('prefers the last logged portion, amount and unit', () => {
    const p = resolveQuickPortion(bread, { amount: 2, unitKey: 'srv:slice', grams: 60, label: 'x' });
    expect(p).toEqual({ amount: 2, unitKey: 'srv:slice', grams: 60, label: '2 × 1 slice (30g)' });
    expect(resolveQuickPortion(bread, { amount: 45, unitKey: 'std:g', grams: 45, label: '45g' }).grams).toBe(45);
  });

  it('remembers the newest amount for foods logged without a stored portion', () => {
    const log = (grams: number, createdAt: string, foodId = 'a') => ({
      ...buildLogEntry({ ...bread, id: foodId }, { amount: grams, unitKey: 'std:g', grams, label: `${grams}g` }, { date: '2026-12-01', hour: 8, minute: 0 }),
      createdAt,
    });
    const kept = { amount: 2, unitKey: 'srv:slice', grams: 60, label: '2 slices' };
    const logs = [log(100, '2026-12-01T08:00:00Z'), log(170, '2026-12-03T08:00:00Z'), log(50, '2026-12-02T08:00:00Z'), log(9, '2026-12-04T08:00:00Z', 'b')];
    const result = lastPortionsByFood(logs, { b: kept });
    expect(result.a).toEqual({ amount: 170, unitKey: 'std:g', grams: 170, label: '170g' });
    expect(result.b).toBe(kept);
  });

  it('falls back to grams when a remembered serving no longer exists', () => {
    const p = resolveQuickPortion(bread, { amount: 2, unitKey: 'srv:gone', grams: 80, label: '2 × old' });
    expect(p).toEqual({ amount: 80, unitKey: 'std:g', grams: 80, label: '80g' });
  });

  it('uses the default serving, then 100 g, for never-logged foods', () => {
    expect(resolveQuickPortion(bread).grams).toBe(30);
    expect(resolveQuickPortion({ ...bread, servings: [{ id: '100g', label: '100g', grams: 100, isDefault: true }] })).toEqual({
      amount: 100,
      unitKey: 'std:g',
      grams: 100,
      label: '100g',
    });
  });

  it('builds a log entry with nutrients scaled to the portion', () => {
    const entry = buildLogEntry(bread, resolveQuickPortion(bread), { date: '2026-12-31', hour: 8, minute: 5 });
    expect(entry.grams).toBe(30);
    expect(entry.nutrients.calories).toBe(75);
    expect(entry.servingLabel).toBe('1 slice (30g)');
    expect(entry.foodId).toBe('seed:bread');
  });
});
