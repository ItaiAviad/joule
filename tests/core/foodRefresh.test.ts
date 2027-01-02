import { describe, expect, it } from 'vitest';
import { afterCheck, dueForCheck } from '@/core/foodRefresh';
import type { FoodItem, NutrientProfile } from '@/types/nutrition';

const NOW = '2027-01-02T12:00:00.000Z';
const food = (per100g: Partial<NutrientProfile>, more: Partial<FoodItem> = {}): FoodItem => ({
  id: 'off:1',
  name: 'Bread',
  barcode: '7290000000008',
  source: 'off',
  origin: 'off',
  per100g: { calories: 250, protein: 9, carbs: 46, fat: 3, fiber: 0, ...per100g },
  servings: [{ id: '100g', label: '100g', grams: 100, isDefault: true }],
  updatedAt: '2026-09-01T00:00:00.000Z',
  ...more,
});

describe('foods that are due for a check', () => {
  it('takes scanned foods that were not checked for 90 days', () => {
    const due = [food({}), food({}, { checkedAt: '2026-09-01T00:00:00Z' }), food({}, { origin: undefined })];
    const rest = [
      food({}, { checkedAt: '2026-12-01T00:00:00Z' }),
      food({}, { userEdited: true }),
      food({}, { origin: 'label-scan' }),
      food({}, { origin: 'manual' }),
      food({}, { barcode: undefined }),
    ];
    expect(dueForCheck([...due, ...rest], Date.parse(NOW))).toEqual(due);
  });
});

describe('a food after a new lookup', () => {
  it('keeps every value that the user has seen and adds the missing ones', () => {
    const fresh = food({ calories: 252, protein: 9.2, fiber: 5, sugar: 3, sodium: 430 }, { name: 'Other', brand: 'Angel' });
    const after = afterCheck(food({ sodium: 400 }), fresh, NOW);
    expect(after.per100g).toEqual({ calories: 250, protein: 9, carbs: 46, fat: 3, fiber: 5, sugar: 3, sodium: 400 });
    expect(after).toMatchObject({ name: 'Bread', brand: 'Angel', checkedAt: NOW, updatedAt: '2026-09-01T00:00:00.000Z' });
  });

  it('does not add a part that is more than its whole', () => {
    expect(afterCheck(food({}), food({ saturatedFat: 3.4, fat: 4 }), NOW).per100g.saturatedFat).toBeUndefined();
  });

  it('stays as it is when the sources now say something else', () => {
    const before = food({});
    expect(afterCheck(before, food({ calories: 320, carbs: 62 }), NOW)).toEqual({ ...before, checkedAt: NOW });
    expect(afterCheck(before, null, NOW)).toEqual({ ...before, checkedAt: NOW });
  });

  it('gets the new values when the old ones contradict each other', () => {
    const wrong = food({ calories: 250, protein: 0, carbs: 0, fat: 0 });
    const fresh = food({ fiber: 4 });
    expect(afterCheck(wrong, fresh, NOW).per100g).toEqual(fresh.per100g);
  });

  it('adds the serving of the package, and the usual portion stays first', () => {
    const fresh = food({}, {
      servings: [{ id: 'serving', label: '1 slice (30g)', grams: 30, isDefault: true }, { id: '100g', label: '100g', grams: 100 }],
    });
    const { servings } = afterCheck(food({}), fresh, NOW);
    expect(servings.map((s) => [s.id, s.isDefault])).toEqual([['100g', true], ['serving', undefined]]);
  });
});
