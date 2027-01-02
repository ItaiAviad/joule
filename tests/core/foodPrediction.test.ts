import { describe, expect, it } from 'vitest';
import { byUse, foodOrderOf, rankPredictedFoods } from '@/core/foodPrediction';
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
      todayKey: '2026-12-30',
    });

    expect(ranked.map((r) => r.foodId)).toEqual(['yogurt', 'rice']);
  });

  it('boosts foods matching the target time of day ', () => {
    const logs: FoodLogEntry[] = [
      makeLog({ id: 'b1', foodId: 'oats', date: '2026-12-29', hour: 8 }),
      makeLog({ id: 'd1', foodId: 'chicken', date: '2026-12-29', hour: 20 }),
    ];

    const morning = rankPredictedFoods(logs, {
      targetHour: 8,
      todayKey: '2026-12-30',
    });
    expect(morning[0]?.foodId).toBe('oats');

    const evening = rankPredictedFoods(logs, {
      targetHour: 20,
      todayKey: '2026-12-30',
    });
    expect(evening[0]?.foodId).toBe('chicken');
  });

  it('recent: the last logged food first, each food once, whatever the hour or how often', () => {
    const at = (foodId: string, date: string, hour: number) =>
      makeLog({ foodId, date, hour, createdAt: `${date}T${String(hour).padStart(2, '0')}:00:00Z` });
    const logs = [
      at('oats', '2026-12-27', 8), at('oats', '2026-12-28', 8), at('oats', '2026-12-29', 8),
      at('chicken', '2026-12-29', 20), at('apple', '2026-12-26', 8),
    ];
    const ranks = rankPredictedFoods(logs, { targetHour: 8, todayKey: '2026-12-30', order: 'recent' });
    expect(ranks.map((r) => r.foodId)).toEqual(['chicken', 'oats', 'apple']);
    expect(ranks[1]!.lastEntry.date).toBe('2026-12-29');
  });

  it('the old switch for hour and day, when off, means recent', () => {
    expect(foodOrderOf({})).toBe('frequent');
    expect(foodOrderOf({ timeOfDayPrediction: false })).toBe('recent');
    expect(foodOrderOf({ timeOfDayPrediction: false, foodOrder: 'frequent' })).toBe('frequent');
  });

  describe('day of the week', () => {
    // 2027-01-01 is a Friday. Oats each morning, pancakes on Fridays at the same hour
    const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
    const daily = Array.from({ length: 28 }, (_, i) => i + 4)
      .filter((n) => (n - 4) % 7 !== 0)
      .map((n) => makeLog({ foodId: 'oats', date: day(n), createdAt: `${day(n)}T08:00:00Z` }));
    const friday = (n: number) => makeLog({ foodId: 'pancakes', date: day(n), createdAt: `${day(n)}T08:00:00Z` });
    const top = (logs: FoodLogEntry[], targetDate: string, targetHour = 8) =>
      rankPredictedFoods(logs, { targetHour, targetDate, todayKey: '2027-01-01' })[0]?.foodId;

    it('puts first what is usual on that day and hour', () => {
      const logs = [...daily, ...[4, 11, 18, 25].map(friday)];
      expect(top(logs, '2027-01-01')).toBe('pancakes');
      expect(top(logs, '2026-12-31')).toBe('oats');
    });

    it('uses only the hour while that day has few logs', () => {
      expect(top([...daily, friday(25)], '2027-01-01')).toBe('oats');
    });

    it('keeps the food of another hour below', () => {
      const dinner = [4, 11, 18, 25].map((n) => ({ ...friday(n), foodId: 'fish', hour: 20 }));
      const logs = [...daily, ...[4, 11, 18, 25].map(friday), ...dinner];
      expect(top(logs, '2027-01-01', 20)).toBe('fish');
      expect(top(logs, '2027-01-01', 8)).toBe('pancakes');
    });
  });

  it('matches fuzzy typos and bilingual queries', () => {
    expect(fuzzyScore('myprotin whey', ['Impact Whey Protein', 'MyProtein'])).toBeGreaterThan(0);
    expect(fuzzyScore('chiken brst', ['Chicken Breast'])).toBeGreaterThan(0);
    expect(fuzzyScore('קוטג', ['Cottage Cheese 5%', 'גבינת קוטג׳ 5%', 'Tnuva'])).toBeGreaterThan(0);
    expect(fuzzyScore('zzzzzz', ['Chicken Breast'])).toBe(0);
  });
});
