import { describe, expect, it } from 'vitest';
import {
  buildMacroPreset,
  computeAdaptiveTdee,
  computeFormulaTdee,
  computeSmartTdee,
  computeWeightTrend,
} from '@/core/tdee';
import type { UserProfile, WeightEntry } from '@/types/biometric';
import type { FoodLogEntry } from '@/types/nutrition';

const BASE_PROFILE: UserProfile = {
  sex: 'male',
  age: 26,
  heightCm: 180,
  bmrFormula: 'auto',
  activityPreset: 'moderate',
  eatKcal: 300,
  tefPercent: 0.1,
  onboardingDismissed: true,
};

describe('TDEE & weight trend engine', () => {
  it('smooths noisy daily scale weights via EWMA', () => {
    const weights: WeightEntry[] = [
      { id: '1', date: '2026-01-01', weightKg: 80.0, createdAt: '2026-01-01T08:00:00Z' },
      { id: '2', date: '2026-01-02', weightKg: 81.2, createdAt: '2026-01-02T08:00:00Z' },
      { id: '3', date: '2026-01-03', weightKg: 79.8, createdAt: '2026-01-03T08:00:00Z' },
    ];
    const trend = computeWeightTrend(weights, 0.1);
    expect(trend).toHaveLength(3);
    expect(trend[0]!.trendKg).toBe(80);
    expect(trend[1]!.trendKg).toBeCloseTo(80.12, 2);
    expect(trend[2]!.trendKg).toBeCloseTo(80.09, 2);
  });

  it('uses Mifflin-St Jeor by default and Katch-McArdle when BF% is provided', () => {
    const mifflin = computeFormulaTdee(BASE_PROFILE, 80);
    expect(mifflin?.formulaUsed).toBe('mifflin');
    expect(mifflin!.bmr).toBe(1800);
    expect(mifflin!.total).toBeGreaterThan(mifflin!.bmr + mifflin!.neat + mifflin!.eat);

    const katch = computeFormulaTdee({ ...BASE_PROFILE, bodyFatPercent: 15 }, 80);
    expect(katch?.formulaUsed).toBe('katch');
    expect(katch?.leanBodyMassKg).toBe(68);
    expect(katch?.bmr).toBe(1839);
  });

  it('computes rolling adaptive TDEE from intake and trend delta', () => {
    const weights: WeightEntry[] = [];
    const logs: FoodLogEntry[] = [];
    // 14 days losing ~0.5kg/week while eating 2000 kcal -> TDEE should be ~2550 kcal
    for (let i = 0; i < 14; i++) {
      const day = String(i + 1).padStart(2, '0');
      const date = `2026-01-${day}`;
      weights.push({
        id: `w${i}`,
        date,
        weightKg: Math.round((80 - i * 0.075) * 100) / 100,
        createdAt: `${date}T08:00:00Z`,
      });
      logs.push({
        id: `l${i}`,
        date,
        hour: 13,
        minute: 0,
        foodId: 'f1',
        foodName: 'Meal',
        source: 'local',
        servingLabel: '100g',
        quantity: 1,
        grams: 100,
        nutrients: { calories: 2000, protein: 160, carbs: 200, fat: 60, fiber: 30 },
        createdAt: `${date}T13:00:00Z`,
      });
    }

    const adaptive = computeAdaptiveTdee(weights, logs, 14, '2026-01-15');
    expect(adaptive.estimatedTdee).toBeGreaterThan(2200);
    expect(adaptive.estimatedTdee).toBeLessThan(2700);
    expect(adaptive.confidence).toBe('high');
  });

  it('excludes today (in-progress day) from rolling adaptive intake average', () => {
    const weights: WeightEntry[] = [
      { id: 'w1', date: '2026-01-01', weightKg: 80.0, createdAt: '2026-01-01T08:00:00Z' },
      { id: 'w2', date: '2026-01-02', weightKg: 80.0, createdAt: '2026-01-02T08:00:00Z' },
      { id: 'w3', date: '2026-01-03', weightKg: 80.0, createdAt: '2026-01-03T08:00:00Z' },
      { id: 'w4', date: '2026-01-04', weightKg: 80.0, createdAt: '2026-01-04T08:00:00Z' },
    ];
    const makeLog = (id: string, date: string, calories: number): FoodLogEntry => ({
      id,
      date,
      hour: 12,
      minute: 0,
      foodId: 'f1',
      foodName: 'Meal',
      source: 'local',
      servingLabel: '100g',
      quantity: 1,
      grams: 100,
      nutrients: { calories, protein: 100, carbs: 100, fat: 50, fiber: 20 },
      createdAt: `${date}T12:00:00Z`,
    });
    const logs: FoodLogEntry[] = [
      makeLog('l1', '2026-01-01', 2200),
      makeLog('l2', '2026-01-02', 2200),
      makeLog('l3', '2026-01-03', 2200),
      makeLog('l4', '2026-01-04', 500), // partial breakfast logged today
    ];

    const adaptive = computeAdaptiveTdee(weights, logs, 14, '2026-01-04');
    expect(adaptive.loggedCalorieDays).toBe(3);
    expect(adaptive.avgIntakeKcal).toBe(2200);
    expect(adaptive.estimatedTdee).toBe(2200);
  });

  it('builds optional macro presets cleanly', () => {
    const preset = buildMacroPreset({ tdeeKcal: 2600, weightKg: 80, calorieDelta: -500 });
    expect(preset.calories).toBe(2100);
    expect(preset.protein).toBe(160);
    expect(preset.fat).toBe(63);
    expect(preset.carbs).toBeGreaterThan(180);
  });

  it('computes Smart TDEE with steps/workouts and reverse-decomposes into BMR/NEAT/EAT/TEF', () => {
    const weights: WeightEntry[] = [
      { id: 'w1', date: '2026-01-01', weightKg: 80, createdAt: '2026-01-01T08:00:00Z' },
    ];
    const smart = computeSmartTdee(
      { ...BASE_PROFILE, dailySteps: 10000, workoutsPerWeek: 4 },
      weights,
      []
    );
    expect(smart).not.toBeNull();
    expect(smart!.mode).toBe('estimated');
    expect(smart!.breakdown.bmr + smart!.breakdown.neat + smart!.breakdown.eat + smart!.breakdown.tef).toBe(
      smart!.tdee
    );
  });
});
