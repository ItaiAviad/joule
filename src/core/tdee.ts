import { APP_CONFIG } from '@/config/app';
import { diffDays } from './dates';
import type {
  ActivityPreset,
  AdaptiveTdeeResult,
  FormulaTdeeBreakdown,
  TrendWeightPoint,
  UserProfile,
  WeightEntry,
} from '@/types/biometric';
import type { DailyTargets, FoodLogEntry } from '@/types/nutrition';

const NEAT_MULTIPLIER_BY_PRESET: Record<Exclude<ActivityPreset, 'custom'>, number> = {
  sedentary: 0.15,    // desk job, <5k steps
  light: 0.25,        // 5k-7.5k steps
  moderate: 0.35,     // 7.5k-10k steps
  active: 0.45,       // 10k-14k steps
  very_active: 0.58,  // physical job / >14k steps
};

/**
 * Exponentially smoothed trend weight (EWMA), MacroFactor-style.
 * Accounts for missing days by scaling alpha slightly when gaps exist.
 */
export function computeWeightTrend(
  entries: WeightEntry[],
  alpha: number = APP_CONFIG.defaults.ewmaAlpha
): TrendWeightPoint[] {
  if (entries.length === 0) return [];

  // Deduplicate by date (latest entry per date wins) and sort ascending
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
      // Effective alpha over multi-day gaps: 1 - (1 - alpha)^gap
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
 * Transparent Formula TDEE Breakdown:
 * - BMR via Mifflin-St Jeor or Katch-McArdle (when BF% is provided)
 * - NEAT (Non-Exercise Activity Thermogenesis)
 * - EAT (Exercise Activity Thermogenesis)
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
    // Mifflin-St Jeor fallback requires height, age, sex; if missing, use sane neutral defaults
    const heightCm = profile.heightCm ?? 175;
    const age = profile.age ?? 28;
    const sexOffset = profile.sex === 'female' ? -161 : 5;
    bmr = 10 * latestWeightKg + 6.25 * heightCm - 5 * age + sexOffset;
  }

  const neat =
    profile.activityPreset === 'custom' && typeof profile.customNeatKcal === 'number'
      ? Math.max(0, profile.customNeatKcal)
      : bmr *
        NEAT_MULTIPLIER_BY_PRESET[
          profile.activityPreset === 'custom' ? 'moderate' : profile.activityPreset
        ];

  const eat = Math.max(0, profile.eatKcal || 0);
  const tefRate = Math.max(0, Math.min(0.25, profile.tefPercent ?? APP_CONFIG.defaults.tefPercent));

  // Total = (BMR + NEAT + EAT) / (1 - TEF) so TEF is tefRate of total expenditure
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
 * Rolling Adaptive Observed TDEE:
 * TDEE ≈ Avg Daily Intake - (TrendWeightDeltaKg * 7700 / days)
 * Pure transparent calculation — never mutates user targets automatically.
 */
export function computeAdaptiveTdee(
  weightEntries: WeightEntry[],
  foodLogs: FoodLogEntry[],
  windowDays: number = APP_CONFIG.defaults.adaptiveWindowDays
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
      note: 'Log at least 2 weigh-ins across several days to unlock adaptive TDEE.',
    };
  }

  const latest = trend[trend.length - 1]!;
  // Find earliest trend point within windowDays (or closest before it)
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
      note: 'Need at least 3 days between weigh-ins for a meaningful trend.',
    };
  }

  // Group calories by date strictly within [start.date, latest.date]
  const dailyCalories = new Map<string, number>();
  for (const log of foodLogs) {
    if (log.date >= start.date && log.date <= latest.date) {
      dailyCalories.set(log.date, (dailyCalories.get(log.date) ?? 0) + log.nutrients.calories);
    }
  }

  // Filter out partially logged days (<400 kcal) so empty/abandoned days don't skew TDEE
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
      note: `Need at least 3 logged nutrition days in the window (${validDays.length} so far).`,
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
    note: `Based on ${validDays.length} logged days over a ${actualSpanDays}-day trend window.`,
  };
}

/**
 * Optional, non-intrusive 1-tap macro preset generator.
 * User explicitly clicks to apply — never forced.
 */
export function buildMacroPreset(params: {
  tdeeKcal: number;
  weightKg: number;
  calorieDelta: number; // e.g., -500 cut, 0 maintain, +250 lean bulk
  proteinPerKg?: number;
  fatShare?: number; // fraction of total calories (default 0.27)
}): DailyTargets {
  const calories = Math.max(1200, Math.round(params.tdeeKcal + params.calorieDelta));
  const protein = Math.round(params.weightKg * (params.proteinPerKg ?? 2.0));
  const fat = Math.round((calories * (params.fatShare ?? 0.27)) / 9);
  const remainingKcal = Math.max(0, calories - protein * 4 - fat * 9);
  const carbs = Math.round(remainingKcal / 4);
  const fiber = Math.max(20, Math.round((calories / 1000) * 14));

  return { calories, protein, carbs, fat, fiber };
}
