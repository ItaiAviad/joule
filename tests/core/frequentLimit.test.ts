import { describe, expect, it } from 'vitest';
import { toDateKey } from '@/core/dates';
import { getFrequentFoods } from '@/providers/registry';
import type { FoodLogEntry } from '@/types/nutrition';

const logs = Array.from({ length: 150 }, (_, i): FoodLogEntry => ({
  id: `l${i}`,
  date: toDateKey(),
  hour: 9,
  minute: 0,
  foodId: `f${i}`,
  foodName: `Food ${i}`,
  source: 'custom',
  servingLabel: 'g',
  quantity: 100,
  grams: 100,
  nutrients: { calories: 100, protein: 1, carbs: 1, fat: 1, fiber: 0 },
  createdAt: new Date().toISOString(),
}));
const ctx = { customFoods: [], recipes: [], cachedFoods: [] };

describe('frequent foods limit', () => {
  it('shows 100 by default and follows the preference', () => {
    expect(getFrequentFoods(logs, ctx)).toHaveLength(100);
    expect(getFrequentFoods(logs, ctx, { frequentLimit: 50 })).toHaveLength(50);
  });
});
