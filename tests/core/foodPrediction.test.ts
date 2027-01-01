import { describe, expect, it } from 'vitest';
import { byUse, rankPredictedFoods } from '@/core/foodPrediction';
import { fuzzyScore } from '@/core/fuzzySearch';
import type { FoodItem, FoodLogEntry } from '@/types/nutrition';

function makeLog(overrides: Partial<FoodLogEntry>): FoodLogEntry {
  return {
    id: `l_${Math.random()}`,
    date: '2026-12-30',
    hour: 8,
    minute: 0,
    foodId: 'oats',
    foodName: 'Oats',
    source: 'local',
    servingLabel: '80g',
    quantity: 80,
    grams: 80,
    nutrients: { calories: 300, protein: 10, carbs: 50, fat: 5, fiber: 8 },
    createdAt: '2026-12-30T08:00:00.000Z',
    ...overrides,
  };
}

describe('smart food prediction & fuzzy search', () => {
  it('orders own foods like Frequent, then foods without logs by newest and name', () => {
    const food = (id: string, updatedAt: string) => ({ id, name: id, updatedAt }) as FoodItem;
    const ranks = rankPredictedFoods(
      [makeLog({ foodId: 'dinner', hour: 20 }), makeLog({ foodId: 'breakfast' }), makeLog({ foodId: 'gone' })],
      { targetHour: 8, todayKey: '2026-12-30' }
    );
    const foods = [
      food('b', '2026-01-01'), food('a', '2026-01-01'), food('new', '2026-12-01'),
      food('dinner', '2025-01-01'), food('breakfast', '2025-01-01'),
    ];
    expect(byUse(foods, ranks).map((f) => f.id)).toEqual(['breakfast', 'dinner', 'new', 'a', 'b']);
  });

  it('weights recent logs higher and cuts off entries past maxAgeDays', () => {
    const logs: FoodLogEntry[] = [
      // Eaten 5 times 60 days ago (past 45d cutoff -> ignored)
      ...Array.from({ length: 5 }, (_, i) =>
        makeLog({ id: `old_${i}`, foodId: 'old_food', date: '2026-10-20', createdAt: '2026-10-20T08:00:00Z' })
      ),
      // Eaten once yesterday
      makeLog({ id: 'recent_1', foodId: 'yogurt', date: '2026-12-29', createdAt: '2026-12-29T08:00:00Z' }),
      // Eaten twice 25 days ago
      makeLog({ id: 'mid_1', foodId: 'rice', date: '2026-12-05', createdAt: '2026-12-05T08:00:00Z' }),
      makeLog({ id: 'mid_2', foodId: 'rice', date: '2026-12-04', createdAt: '2026-12-04T08:00:00Z' }),
    ];

    const ranked = rankPredictedFoods(logs, {
      maxAgeDays: 45,
      targetHour: 8,
      useTimeOfDay: false,
      todayKey: '2026-12-30',
    });

    expect(ranked.map((r) => r.foodId)).toEqual(['yogurt', 'rice']);
  });

  it('boosts foods matching the target time of day when enabled', () => {
    const logs: FoodLogEntry[] = [
      makeLog({ id: 'b1', foodId: 'oats', date: '2026-12-29', hour: 8 }),
      makeLog({ id: 'd1', foodId: 'chicken', date: '2026-12-29', hour: 20 }),
    ];

    const morning = rankPredictedFoods(logs, {
      targetHour: 8,
      useTimeOfDay: true,
      todayKey: '2026-12-30',
    });
    expect(morning[0]?.foodId).toBe('oats');

    const evening = rankPredictedFoods(logs, {
      targetHour: 20,
      useTimeOfDay: true,
      todayKey: '2026-12-30',
    });
    expect(evening[0]?.foodId).toBe('chicken');
  });

  it('matches fuzzy typos and bilingual queries', () => {
    expect(fuzzyScore('myprotin whey', ['Impact Whey Protein', 'MyProtein'])).toBeGreaterThan(0);
    expect(fuzzyScore('chiken brst', ['Chicken Breast'])).toBeGreaterThan(0);
    expect(fuzzyScore('קוטג', ['Cottage Cheese 5%', 'גבינת קוטג׳ 5%', 'Tnuva'])).toBeGreaterThan(0);
    expect(fuzzyScore('zzzzzz', ['Chicken Breast'])).toBe(0);
  });
});
