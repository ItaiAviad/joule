import { APP_CONFIG } from '@/config/app';
import { computeAgeFromBirthDate, diffDays, toDateKey } from './dates';
import type {
  ActivityPreset,
  AdaptiveTdeeResult,
  FormulaTdeeBreakdown,
  SmartTdeeResult,
  TrendWeightPoint,
  UserProfile,
  WeightEntry,
} from '@/types/biometric';
import type { DailyTargets, FoodLogEntry } from '@/types/nutrition';

const STEPS_BY_LEGACY_PRESET: Record<Exclude<ActivityPreset, 'custom'>, number> = {
  sedentary: 4000,
  light: 6500,
  moderate: 9000,
  active: 12000,
  very_active: 15500,
};

/** Resolve effective daily steps from profile */
export function resolveDailySteps(profile: UserProfile): number {
  if (typeof profile.dailySteps === 'number' && profile.dailySteps >= 0) {
    return profile.dailySteps;
  }
  const key = profile.activityPreset === 'custom' ? 'moderate' : profile.activityPreset;
  return STEPS_BY_LEGACY_PRESET[key];
}

/**
 * Exponentially smoothed trend weight (EWMA), MacroFactor-style.
 * Accounts for missing days by scaling alpha when gaps exist.
 */
export function computeWeightTrend(
  entries: WeightEntry[],
  alpha: number = APP_CONFIG.defaults.ewmaAlpha
): TrendWeightPoint[] {
  if (entries.length === 0) return [];

  const byDate = new Map<string, WeightEntry>();
  for (const entry of entries) {
    const existing = byDate.get(entry.date);
    if (!existing || entry.createdAt >= existing.createdAt) {
      byDate.set(entry.date, entry);
    }
  }
  const sorted = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));

  const points: TrendWeightPoint[] = [];
  let prevTrend = sorted[0]!.weightKg;
  let prevDate = sorted[0]!.date;

  for (let i = 0; i < sorted.length; i++) {
    const e = sorted[i]!;
    if (i === 0) {
      prevTrend = e.weightKg;
    } else {
      const gap = Math.max(1, diffDays(prevDate, e.date));
      const effAlpha = 1 - Math.pow(1 - alpha, Math.min(gap, 7));
      prevTrend = prevTrend + effAlpha * (e.weightKg - prevTrend);
    }
    prevDate = e.date;
    const roundedTrend = Math.round(prevTrend * 100) / 100;
    points.push({
      date: e.date,
      scaleKg: e.weightKg,
      trendKg: roundedTrend,
      deltaFromTrend: Math.round((e.weightKg - roundedTrend) * 100) / 100,
    });
  }

  return points;
}

/**
 * Estimate daily EAT from weekly training sessions & duration.
 * ~4.8 net METs average across resistance + moderate conditioning.
 */
export function estimateDailyEatKcal(
  weightKg: number,
  workoutsPerWeek: number,
  avgMinutes: number = 50
): number {
  if (workoutsPerWeek <= 0 || avgMinutes <= 0 || weightKg <= 0) return 0;
  const weeklyHours = (workoutsPerWeek * avgMinutes) / 60;
  return Math.round((weightKg * 4.8 * weeklyHours) / 7);
}

/**
 * Estimate daily NEAT from BMR (postural/fidgeting baseline ~10% BMR) + daily steps
 * (~0.00045 kcal per kg per step, i.e., ~34 kcal per 1000 steps at 75 kg).
 */
export function estimateDailyNeatKcal(bmr: number, weightKg: number, dailySteps: number): number {
  const baselinePostural = bmr * 0.1;
  const stepBurn = weightKg * 0.00045 * Math.max(0, dailySteps);
  return Math.round(baselinePostural + stepBurn);
}

/**
 * Formula TDEE Breakdown from profile, steps, and workouts:
 * - BMR (Mifflin-St Jeor or Katch-McArdle when BF% is provided)
 * - NEAT (steps + postural baseline, or manual override)
 * - EAT (weekly workouts, or manual override)
 * - TEF (Thermic Effect of Food)
 */
export function computeFormulaTdee(
  profile: UserProfile,
  latestWeightKg?: number
): FormulaTdeeBreakdown | null {
  if (!latestWeightKg || latestWeightKg <= 0) return null;

  const canUseKatch =
    typeof profile.bodyFatPercent === 'number' &&
    profile.bodyFatPercent >= 3 &&
    profile.bodyFatPercent <= 60;

  const useKatch =
    profile.bmrFormula === 'katch'
      ? canUseKatch
      : profile.bmrFormula === 'auto' && canUseKatch;

  let bmr = 0;
  let leanBodyMassKg: number | undefined;

  if (useKatch && profile.bodyFatPercent !== undefined) {
    leanBodyMassKg = Math.round(latestWeightKg * (1 - profile.bodyFatPercent / 100) * 10) / 10;
    bmr = 370 + 21.6 * leanBodyMassKg;
  } else {
    const heightCm = profile.heightCm ?? 175;
    const age = computeAgeFromBirthDate(profile.birthDate) ?? profile.age ?? 28;
    const sexOffset = profile.sex === 'female' ? -161 : 5;
    bmr = 10 * latestWeightKg + 6.25 * heightCm - 5 * age + sexOffset;
  }

  const steps = resolveDailySteps(profile);
  const neat =
    profile.useManualTdeeKcal && typeof profile.customNeatKcal === 'number'
      ? Math.max(0, profile.customNeatKcal)
      : estimateDailyNeatKcal(bmr, latestWeightKg, steps);

  const workouts = profile.workoutsPerWeek ?? 3;
  const eat =
    profile.useManualTdeeKcal
      ? Math.max(0, profile.eatKcal || 0)
      : estimateDailyEatKcal(latestWeightKg, workouts, profile.avgWorkoutMinutes ?? 50);

  const tefRate = Math.max(0, Math.min(0.25, profile.tefPercent ?? APP_CONFIG.defaults.tefPercent));
  const nonTef = bmr + neat + eat;
  const total = nonTef / (1 - tefRate);
  const tef = total - nonTef;

  return {
    formulaUsed: useKatch ? 'katch' : 'mifflin',
    bmr: Math.round(bmr),
    neat: Math.round(neat),
    eat: Math.round(eat),
    tef: Math.round(tef),
    total: Math.round(total),
    leanBodyMassKg,
  };
}

/**
 * Rolling Adaptive Observed TDEE from real intake + trend weight velocity.
 */
export function computeAdaptiveTdee(
  weightEntries: WeightEntry[],
  foodLogs: FoodLogEntry[],
  windowDays: number = APP_CONFIG.defaults.adaptiveWindowDays,
  todayKey: string = toDateKey()
): AdaptiveTdeeResult {
  const trend = computeWeightTrend(weightEntries);
  if (trend.length < 2) {
    return {
      estimatedTdee: null,
      windowDays,
      loggedCalorieDays: 0,
      avgIntakeKcal: null,
      trendChangeKg: null,
      weeklyRateKg: null,
      confidence: 'low',
      note: 'Log at least 2 weights for adaptive TDEE',
    };
  }

  const latest = trend[trend.length - 1]!;
  let start = trend[0]!;
  for (let i = trend.length - 2; i >= 0; i--) {
    const candidate = trend[i]!;
    const span = diffDays(candidate.date, latest.date);
    start = candidate;
    if (span >= windowDays) break;
  }

  const actualSpanDays = diffDays(start.date, latest.date);
  if (actualSpanDays < 3) {
    return {
      estimatedTdee: null,
      windowDays: actualSpanDays,
      loggedCalorieDays: 0,
      avgIntakeKcal: null,
      trendChangeKg: null,
      weeklyRateKg: null,
      confidence: 'low',
      note: 'Log weights across 3+ days',
    };
  }

  const dailyCalories = new Map<string, number>();
  for (const log of foodLogs) {
    if (log.date >= start.date && log.date <= latest.date && log.date < todayKey) {
      dailyCalories.set(log.date, (dailyCalories.get(log.date) ?? 0) + log.nutrients.calories);
    }
  }

  const validDays = Array.from(dailyCalories.values()).filter((kcal) => kcal >= 400);
  if (validDays.length < 3) {
    return {
      estimatedTdee: null,
      windowDays: actualSpanDays,
      loggedCalorieDays: validDays.length,
      avgIntakeKcal: null,
      trendChangeKg: Math.round((latest.trendKg - start.trendKg) * 100) / 100,
      weeklyRateKg: Math.round(((latest.trendKg - start.trendKg) / actualSpanDays) * 7 * 100) / 100,
      confidence: 'low',
      note: `Log food on 3+ days (${validDays.length} logged)`,
    };
  }

  const avgIntake = validDays.reduce((a, b) => a + b, 0) / validDays.length;
  const trendChangeKg = latest.trendKg - start.trendKg;
  const dailyEnergyImbalance =
    (trendChangeKg * APP_CONFIG.defaults.kcalPerKgBodyweight) / actualSpanDays;
  const estimatedTdee = Math.round(avgIntake - dailyEnergyImbalance);
  const weeklyRateKg = Math.round((trendChangeKg / actualSpanDays) * 7 * 100) / 100;

  const coverage = validDays.length / actualSpanDays;
  const confidence: AdaptiveTdeeResult['confidence'] =
    actualSpanDays >= 12 && coverage >= 0.75
      ? 'high'
      : actualSpanDays >= 6 && coverage >= 0.5
        ? 'medium'
        : 'low';

  return {
    estimatedTdee: Math.max(800, Math.min(7000, estimatedTdee)),
    windowDays: actualSpanDays,
    loggedCalorieDays: validDays.length,
    avgIntakeKcal: Math.round(avgIntake),
    trendChangeKg: Math.round(trendChangeKg * 100) / 100,
    weeklyRateKg,
    confidence,
    note: `Based on ${validDays.length} logged days over ${actualSpanDays}d`,
  };
}

/**
 * Smart Unified TDEE + Reverse Decomposition:
 * 1. Computes Formula TDEE prior from all user inputs (weight, BF%, steps, workouts).
 * 2. Computes Observed TDEE from real calories & trend weight.
 * 3. Smoothly blends Observed + Prior by confidence (0 -> 1) so early noise stays stable.
 * 4. Reverse-decomposes the final TDEE back into BMR, TEF, EAT, and adaptive NEAT residual.
 */
export function computeSmartTdee(
  profile: UserProfile,
  weightEntries: WeightEntry[],
  foodLogs: FoodLogEntry[],
  windowDays: number = APP_CONFIG.defaults.adaptiveWindowDays,
  todayKey: string = toDateKey()
): SmartTdeeResult | null {
  const trend = computeWeightTrend(weightEntries);
  const latestKg = trend[trend.length - 1]?.trendKg ?? trend[trend.length - 1]?.scaleKg;
  const formula = computeFormulaTdee(profile, latestKg);
  if (!formula) return null;

  const adaptive = computeAdaptiveTdee(weightEntries, foodLogs, windowDays, todayKey);

  let observedWeight = 0;
  if (adaptive.estimatedTdee !== null) {
    // Ramp smoothly from 0.25 at 3 days to 0.92 at 14+ high-confidence days
    const dayFactor = Math.min(1, adaptive.loggedCalorieDays / 14);
    const confBoost = adaptive.confidence === 'high' ? 0.92 : adaptive.confidence === 'medium' ? 0.68 : 0.35;
    observedWeight = Math.round(Math.min(confBoost, 0.2 + dayFactor * 0.72) * 100) / 100;
  }

  const finalTdee =
    adaptive.estimatedTdee !== null
      ? Math.round(formula.total * (1 - observedWeight) + adaptive.estimatedTdee * observedWeight)
      : formula.total;

  const mode: SmartTdeeResult['mode'] =
    observedWeight >= 0.8 ? 'observed' : observedWeight > 0 ? 'blended' : 'estimated';

  // Reverse decomposition of finalTdee into BMR, TEF, EAT, and NEAT residual
  const tefRate = Math.max(0, Math.min(0.25, profile.tefPercent ?? APP_CONFIG.defaults.tefPercent));
  const tef = Math.round((adaptive.avgIntakeKcal ?? finalTdee) * tefRate);
  const bmr = formula.bmr;
  const eat = formula.eat;
  const neat = Math.max(0, finalTdee - bmr - eat - tef);

  return {
    tdee: finalTdee,
    formulaTdee: formula.total,
    observedTdee: adaptive.estimatedTdee,
    observedWeight,
    mode,
    breakdown: {
      formulaUsed: formula.formulaUsed,
      bmr,
      neat,
      eat,
      tef,
      total: bmr + neat + eat + tef,
      leanBodyMassKg: formula.leanBodyMassKg,
    },
    adaptive,
  };
}

/**
 * Optional, non-intrusive 1-tap macro preset generator.
 */
export function buildMacroPreset(params: {
  tdeeKcal: number;
  weightKg: number;
  calorieDelta: number;
  proteinPerKg?: number;
  fatShare?: number;
}): DailyTargets {
  const calories = Math.max(1200, Math.round(params.tdeeKcal + params.calorieDelta));
  const protein = Math.round(params.weightKg * (params.proteinPerKg ?? 2.0));
  const fat = Math.round((calories * (params.fatShare ?? 0.27)) / 9);
  const remainingKcal = Math.max(0, calories - protein * 4 - fat * 9);
  const carbs = Math.round(remainingKcal / 4);
  const fiber = Math.max(20, Math.round((calories / 1000) * 14));

  return { calories, protein, carbs, fat, fiber };
}
