import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/dates';
import { computeFormulaTdee, computeSmartTdee, computeWeeklyRate, computeWeightTrend } from '@/core/tdee';
import type { UserProfile, WeightEntry } from '@/types/biometric';
import type { FoodLogEntry } from '@/types/nutrition';

const TODAY = '2026-03-01';
const PROFILE: UserProfile = {
  sex: 'male', age: 26, heightCm: 180, bmrFormula: 'auto', activityPreset: 'moderate',
  dailySteps: 8000, workoutsPerWeek: 3, eatKcal: 300, tefPercent: 0.1,
};
const FORMULA = computeFormulaTdee(PROFILE, 80)!.total;

const meal = (date: string, calories: number): FoodLogEntry => ({
  id: `l-${date}-${calories}`, date, hour: 12, minute: 0, foodId: 'f', foodName: 'Meal', source: 'local',
  servingLabel: '100g', quantity: 1, grams: 100,
  nutrients: { calories, protein: 100, carbs: 100, fat: 50, fiber: 20 }, createdAt: `${date}T12:00:00Z`,
});
/** Same numbers on each run, about normal with a deviation of 1 */
function noise(seed: number) {
  let x = seed;
  const next = () => (x = (x * 48271) % 2147483647) / 2147483647;
  return () => (next() + next() + next() + next() - 2) * Math.sqrt(3);
}

interface Options {
  days: number; intake?: number; trueTdee?: number; scaleNoise?: number; seed?: number;
  weighEvery?: number; eats?: (day: number) => number;
}
/** A person who weighs in on the morning of each day up to today; `eats` is what they log */
function person({ days, intake = 2200, trueTdee = 2900, scaleNoise = 0, seed = 1, weighEvery = 1, eats }: Options) {
  const rand = noise(seed);
  const weights: WeightEntry[] = [];
  const logs: FoodLogEntry[] = [];
  for (let d = 0; d <= days; d++) {
    const date = addDays(TODAY, d - days);
    const weightKg = 80 + (d * (intake - trueTdee)) / 7700 + rand() * scaleNoise;
    if ((days - d) % weighEvery === 0) weights.push({ id: `w${d}`, date, weightKg, createdAt: `${date}T07:00:00Z` });
    const logged = eats ? eats(d) : intake;
    if (d < days && logged > 0) logs.push(meal(date, logged));
  }
  return { weights, logs };
}
const smartOf = ({ weights, logs }: ReturnType<typeof person>, profile = PROFILE) => {
  const smart = computeSmartTdee(profile, weights, logs, TODAY)!;
  const { bmr, neat, eat, tef, total } = smart.breakdown;
  expect(bmr + neat + eat + tef).toBe(total);
  expect(total).toBe(smart.tdee);
  expect(Math.min(bmr, neat, eat, tef)).toBeGreaterThanOrEqual(0);
  return smart;
};
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe('measured TDEE', () => {
  it('uses only the formula with no food logs', () => {
    const smart = smartOf(person({ days: 28, eats: () => 0 }));
    expect(smart.adaptive.errorKcal).toBeNull();
    expect(smart.tdee).toBe(smart.formula.total);
  });

  it('uses only the formula after 4 days', () => {
    const smart = smartOf(person({ days: 4, scaleNoise: 0.6 }));
    expect(smart.tdee).toBe(smart.formula.total);
    expect(smart.adaptive.avgIntakeKcal).toBeNull();
  });

  it('trusts the log more with each week', () => {
    const shares = [7, 14, 21, 28].map((days) => smartOf(person({ days, scaleNoise: 0.6 })).observedWeight);
    expect(shares).toEqual([...shares].sort((a, b) => a - b));
    expect(shares[0]).toBeLessThan(0.3);
    expect(shares[1]).toBeGreaterThan(0.25);
    expect(shares[1]).toBeLessThan(0.6);
    expect(shares[3]).toBeGreaterThan(0.6);
  });

  it('approaches the true TDEE of noisy weigh-ins, closer after 28 days than after 14', () => {
    for (const trueTdee of [2000, 3300]) {
      const miss = (days: number) =>
        mean(Array.from({ length: 40 }, (_, i) =>
          Math.abs(smartOf(person({ days, trueTdee, scaleNoise: 0.6, seed: 1000 + i * 77 })).tdee - trueTdee)));
      expect(miss(28)).toBeLessThan(miss(14));
      expect(miss(28)).toBeLessThan(300);
      expect(miss(28)).toBeLessThan(Math.abs(FORMULA - trueTdee) / 2);
    }
  });

  it('stays near the formula in the first week, whatever the scale says', () => {
    for (let i = 0; i < 40; i++) {
      const smart = smartOf(person({ days: 7, trueTdee: FORMULA, scaleNoise: 1, seed: 50 + i * 31 }));
      expect(Math.abs(smart.tdee - FORMULA)).toBeLessThan(500);
    }
  });

  it('trusts weekly weigh-ins less than daily ones', () => {
    const daily = smartOf(person({ days: 28 }));
    const weekly = smartOf(person({ days: 28, weighEvery: 7 }));
    expect(weekly.observedWeight).toBeGreaterThan(0.4);
    expect(weekly.observedWeight).toBeLessThan(daily.observedWeight);
    expect(smartOf(person({ days: 28, weighEvery: 14 })).observedWeight).toBe(0);
  });

  it('leaves out half-logged days and trusts the rest less', () => {
    const full = smartOf(person({ days: 28 }));
    const smart = smartOf(person({ days: 28, eats: (d) => (d % 2 ? 2200 : 900) }));
    expect(smart.adaptive.avgIntakeKcal).toBe(2200);
    expect(smart.adaptive.foodDays).toBe(14);
    expect(smart.observedWeight).toBeLessThan(full.observedWeight);
    expect(smart.adaptive.errorKcal!).toBeGreaterThan(full.adaptive.errorKcal!);
    expect(smartOf(person({ days: 28, eats: () => 700 })).observedWeight).toBe(0);
  });

  it('does not count food of today, or from before the weigh-ins', () => {
    const data = person({ days: 14 });
    const smart = smartOf({ weights: data.weights, logs: [...data.logs, meal(TODAY, 1500), meal('2026-02-05', 6000)] });
    expect(smart.adaptive.avgIntakeKcal).toBe(2200);
  });

  it('looks past typing errors on the scale and in the log', () => {
    const data = person({ days: 28, scaleNoise: 0.4 });
    const right = smartOf(data).tdee;
    data.weights[20]!.weightKg = 800;
    data.logs[10]!.nutrients.calories = 22000;
    expect(Math.abs(smartOf(data).tdee - right)).toBeLessThan(60);
  });

  it('shows a weekly rate only when the weigh-ins can carry it', () => {
    const rate = (o: Options) => computeWeeklyRate(computeWeightTrend(person(o).weights), TODAY);
    expect(rate({ days: 4, scaleNoise: 0.6 })).toBeNull();
    expect(rate({ days: 7 })).toBeNull();
    expect(rate({ days: 14 })).toBeCloseTo(-0.64, 2);
    expect(rate({ days: 28, weighEvery: 7 })).toBeCloseTo(-0.64, 2);
  });
});

describe('workouts', () => {
  it('counts energy above rest and keeps the earlier default', () => {
    const eat = (workoutMet?: number) => computeFormulaTdee({ ...PROFILE, workoutMet }, 80)!.eat;
    expect(eat()).toBe(Math.round((80 * 4.8 * 2.5) / 7));
    expect(eat(4)).toBe(Math.round((80 * 3 * 2.5) / 7));
    expect(eat(10)).toBe(Math.round((80 * 9 * 2.5) / 7));
  });

  it('keeps manual NEAT and EAT when workouts change', () => {
    const manual = { ...PROFILE, useManualTdeeKcal: true, customNeatKcal: 450, eatKcal: 210 };
    const a = computeFormulaTdee(manual, 80)!;
    expect([a.neat, a.eat]).toEqual([450, 210]);
    expect(computeFormulaTdee({ ...manual, workoutMet: 10, workoutsPerWeek: 7 }, 80)).toEqual(a);
  });
});
