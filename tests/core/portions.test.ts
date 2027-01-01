import { describe, expect, it } from 'vitest';
import {
  buildLogEntry,
  entriesToIngredients,
  entryPer100g,
  lastPortionsByFood,
  makePortion,
  portionLabel,
  portionText,
  portionUnits,
  resolveQuickPortion,
} from '@/core/portions';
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
    expect(portionLabel(2, { kind: 'serving', label: '1 slice (30g)' })).toBe('2 × slice (30g)');
    expect(portionLabel(1.5, { kind: 'serving', label: '1 srv (80g)' })).toBe('1.5 srv (120g)');
    expect(portionText('1 serving (80g)', 80)).toBe('1 srv (80g)');
  });

  it('prefers the last logged portion, amount and unit', () => {
    const p = resolveQuickPortion(bread, { amount: 2, unitKey: 'srv:slice', grams: 60, label: 'x' });
    expect(p).toEqual({ amount: 2, unitKey: 'srv:slice', grams: 60, label: '2 × slice (30g)' });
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

  const when = { date: '2026-12-31', hour: 8, minute: 0 };
  const unit = (key: string) => portionUnits(bread).find((u) => u.key === key)!;

  it('offers the measured unit again, not its grams', () => {
    const tsp = buildLogEntry(bread, makePortion(1, unit('std:tsp')), when);
    expect(tsp.grams).toBe(5);
    expect(lastPortionsByFood([tsp], {})[bread.id]).toMatchObject({ amount: 1, unitKey: 'std:tsp', grams: 5 });
  });

  it('reads the unit of old entries from their label', () => {
    const old = (label: string, quantity: number, grams: number) => {
      const entry = { ...buildLogEntry(bread, makePortion(1, unit('std:g')), when), servingLabel: label, quantity, grams };
      delete entry.unitKey;
      return resolveQuickPortion(bread, lastPortionsByFood([entry], {})[bread.id]);
    };
    expect(old('1.5 tbsp', 1.5, 22.5)).toMatchObject({ amount: 1.5, unitKey: 'std:tbsp' });
    expect(old('2 × 1 slice (30g)', 2, 60)).toMatchObject({ amount: 2, unitKey: 'srv:slice', grams: 60 });
    expect(old('1 slice (30g)', 1, 30)).toMatchObject({ amount: 1, unitKey: 'srv:slice' });
    expect(old('3 × gone', 3, 75)).toMatchObject({ amount: 75, unitKey: 'std:g' });
  });

  it('turns logged foods into ingredients that keep unit and calories', () => {
    const slice = buildLogEntry(bread, makePortion(2, unit('srv:slice')), when);
    const quick = { ...slice, id: 'q', foodId: 'q', grams: 0, nutrients: { calories: 333, protein: 5, carbs: 6, fat: 7, fiber: 0 } };
    const [a, b] = entriesToIngredients([slice, quick], (id) => (id === bread.id ? bread : undefined));
    expect(a).toMatchObject({ grams: 60, per100g: bread.per100g, portion: { amount: 2, unitKey: 'srv:slice' } });
    expect((b!.per100g.calories * b!.grams) / 100).toBe(333);
    expect(entryPer100g(slice).calories).toBe(250);
  });
});
