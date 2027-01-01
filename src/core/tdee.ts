import { APP_CONFIG } from '@/config/app';
import { addDays, computeAgeFromBirthDate, diffDays, toDateKey } from './dates';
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
 * Workout intensities as total MET (Compendium of Physical Activities).
 * The default gives the same energy as before the choice existed.
 */
export const DEFAULT_WORKOUT_MET = 5.8;
export const WORKOUT_INTENSITIES = [
  { met: 4, label: 'Light', example: 'skills, long rests' },
  { met: DEFAULT_WORKOUT_MET, label: 'Moderate', example: 'weights' },
  { met: 7.5, label: 'Hard', example: 'circuits' },
  { met: 10, label: 'Very hard', example: 'jump rope' },
] as const;

/**
 * Estimate daily EAT from weekly training sessions, duration and intensity.
 * BMR already holds the energy at rest (1 MET) for these hours, so only MET - 1 counts.
 */
export function estimateDailyEatKcal(
  weightKg: number,
  workoutsPerWeek: number,
  avgMinutes: number = 50,
  met: number = DEFAULT_WORKOUT_MET
): number {
  if (workoutsPerWeek <= 0 || avgMinutes <= 0 || weightKg <= 0) return 0;
  const weeklyHours = (workoutsPerWeek * avgMinutes) / 60;
  return Math.round((weightKg * Math.max(0, met - 1) * weeklyHours) / 7);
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
      : estimateDailyEatKcal(latestWeightKg, workouts, profile.avgWorkoutMinutes ?? 50, profile.workoutMet);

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

/** Long enough for the weight slope to stand out from daily water changes */
const WINDOW_DAYS = 28;
/** Less data than this gives no measurement; just above it the blend still trusts the formulas most */
const MIN_SPAN_DAYS = 7;
const MIN_WEIGH_INS = 4;
const MIN_FOOD_DAYS = 5;
/** Usual daily scatter of the scale (kg), counted as this many weigh-ins until the user's own scatter is known */
const SCALE_NOISE_KG = 0.6;
const SCALE_NOISE_WEIGH_INS = 10;
/** How far food on days without a full log can be from the days with one */
const UNLOGGED_DAY_ERROR_KCAL = 800;
/** Usual error of the formula total for one person */
const FORMULA_ERROR_KCAL = 300;
/** A weekly rate with a larger error than this says nothing; daily weigh-ins get below it in about two weeks */
const MAX_RATE_ERROR_KG = 0.3;

/**
 * Least-squares line through the scale weights, with the standard error of its slope.
 * The EWMA trend starts flat and lags, so its two ends show only half of a real change after two weeks.
 */
function fitWeightSlope(points: TrendWeightPoint[]): { kgPerDay: number; error: number } | null {
  if (points.length < 2) return null;
  const n = points.length;
  const xs = points.map((p) => diffDays(points[0]!.date, p.date));
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = points.reduce((a, p) => a + p.scaleKg, 0) / n;
  let sxx = 0;
  let sxy = 0;
  points.forEach((p, i) => {
    sxx += (xs[i]! - meanX) ** 2;
    sxy += (xs[i]! - meanX) * (p.scaleKg - meanY);
  });
  const kgPerDay = sxy / sxx;
  const scatter = points.reduce((a, p, i) => a + (p.scaleKg - meanY - kgPerDay * (xs[i]! - meanX)) ** 2, 0);
  const variance =
    (SCALE_NOISE_WEIGH_INS * SCALE_NOISE_KG ** 2 + scatter) / (SCALE_NOISE_WEIGH_INS + n - 2);
  return { kgPerDay, error: Math.sqrt(variance / sxx) };
}

/** Weight change per week over the last four weeks, or null while the weigh-ins cannot show it yet. */
export function computeWeeklyRate(trend: TrendWeightPoint[], todayKey: string = toDateKey()): number | null {
  const from = addDays(todayKey, -WINDOW_DAYS);
  const slope = fitWeightSlope(trend.filter((p) => p.date >= from && p.date <= todayKey));
  return slope && slope.error * 7 <= MAX_RATE_ERROR_KG ? Math.round(slope.kgPerDay * 700) / 100 : null;
}

/** Calories of each full food day. A day far below the user's usual day, or below half of BMR, is half logged. */
function fullFoodDays(foodLogs: FoodLogEntry[], from: string, before: string, bmr: number): Map<string, number> {
  const days = new Map<string, number>();
  for (const log of foodLogs) {
    if (log.date >= from && log.date < before) {
      days.set(log.date, (days.get(log.date) ?? 0) + log.nutrients.calories);
    }
  }
  const sorted = [...days.values()].filter((kcal) => kcal >= 400).sort((a, b) => a - b);
  // The upper quartile stays a full day even when most days are half logged
  const usual = sorted[Math.floor(sorted.length * 0.75)] ?? 0;
  const least = Math.max(400, usual / 2, bmr / 2);
  for (const [date, kcal] of days) if (kcal < least) days.delete(date);
  return days;
}

/**
 * Observed TDEE = average food - energy of the weight change, over the days that have both.
 * `errorKcal` tells how far off it can be: it falls with more weigh-ins, a longer span and fewer food gaps.
 */
export function computeAdaptiveTdee(
  weightEntries: WeightEntry[],
  foodLogs: FoodLogEntry[],
  windowDays: number = WINDOW_DAYS,
  todayKey: string = toDateKey(),
  bmr: number = 0
): AdaptiveTdeeResult {
  const from = addDays(todayKey, -windowDays);
  const food = fullFoodDays(foodLogs, from, todayKey, bmr);
  const foodDates = [...food.keys()].sort();
  const pending = (note: string): AdaptiveTdeeResult => ({
    estimatedTdee: null,
    errorKcal: null,
    windowDays: 0,
    loggedCalorieDays: food.size,
    avgIntakeKcal: null,
    trendChangeKg: null,
    confidence: 'low',
    note,
  });
  const needsFood = (logged: number) => pending(`Measured after ${MIN_FOOD_DAYS} full food days (${logged} logged)`);
  if (food.size < MIN_FOOD_DAYS) return needsFood(food.size);

  // The weigh-in on the morning after the last food day still shows that food
  const firstFood = foodDates[0]!;
  const afterFood = addDays(foodDates[foodDates.length - 1]!, 1);
  const points = computeWeightTrend(weightEntries).filter((p) => p.date >= firstFood && p.date <= afterFood);
  const spanDays = points.length > 0 ? diffDays(points[0]!.date, points[points.length - 1]!.date) : 0;
  const slope = fitWeightSlope(points);
  if (!slope || points.length < MIN_WEIGH_INS || spanDays < MIN_SPAN_DAYS) {
    return pending(`Measured after ${MIN_WEIGH_INS} weigh-ins over ${MIN_SPAN_DAYS} days`);
  }

  const first = points[0]!.date;
  const last = points[points.length - 1]!.date;
  const intakes = foodDates.filter((d) => d >= first && d < last).map((d) => food.get(d)!);
  if (intakes.length < MIN_FOOD_DAYS) return needsFood(intakes.length);

  const avgIntake = intakes.reduce((a, b) => a + b, 0) / intakes.length;
  const kcalPerKg = APP_CONFIG.defaults.kcalPerKgBodyweight;
  const gaps = 1 - intakes.length / spanDays;
  const errorKcal = Math.hypot(slope.error * kcalPerKg, gaps * UNLOGGED_DAY_ERROR_KCAL);

  return {
    estimatedTdee: Math.max(800, Math.min(7000, Math.round(avgIntake - slope.kgPerDay * kcalPerKg))),
    errorKcal: Math.round(errorKcal),
    windowDays: spanDays,
    loggedCalorieDays: intakes.length,
    avgIntakeKcal: Math.round(avgIntake),
    trendChangeKg: Math.round(slope.kgPerDay * spanDays * 100) / 100,
    confidence: errorKcal <= FORMULA_ERROR_KCAL / 2 ? 'high' : errorKcal <= FORMULA_ERROR_KCAL ? 'medium' : 'low',
    note: `From ${intakes.length} full food days and ${points.length} weigh-ins`,
  };
}

/**
 * Smart Unified TDEE + Reverse Decomposition:
 * 1. Formula TDEE from all user inputs (weight, BF%, steps, workouts).
 * 2. Observed TDEE from real calories and weight change.
 * 3. Each counts by its error (inverse variance): with daily logs the observed part is about
 *    10% after 1 week, 50% after 2 weeks and 90% after 4 weeks.
 * 4. BMR, EAT and TEF keep their size and NEAT takes the rest, so the parts always add up to the total.
 */
export function computeSmartTdee(
  profile: UserProfile,
  weightEntries: WeightEntry[],
  foodLogs: FoodLogEntry[],
  windowDays: number = WINDOW_DAYS,
  todayKey: string = toDateKey()
): SmartTdeeResult | null {
  const trend = computeWeightTrend(weightEntries);
  const formula = computeFormulaTdee(profile, trend[trend.length - 1]?.trendKg);
  if (!formula) return null;

  const adaptive = computeAdaptiveTdee(weightEntries, foodLogs, windowDays, todayKey, formula.bmr);
  const observedWeight =
    adaptive.errorKcal === null
      ? 0
      : Math.round((100 * FORMULA_ERROR_KCAL ** 2) / (FORMULA_ERROR_KCAL ** 2 + adaptive.errorKcal ** 2)) / 100;
  const observed = adaptive.estimatedTdee ?? formula.total;
  const tdee = Math.round(formula.total * (1 - observedWeight) + observed * observedWeight);

  const tefRate = Math.max(0, Math.min(0.25, profile.tefPercent ?? APP_CONFIG.defaults.tefPercent));
  const tef = Math.round((adaptive.avgIntakeKcal ?? tdee) * tefRate);
  // A measured total can be too small for all parts
  const bmr = Math.max(0, Math.min(formula.bmr, tdee - tef));
  const eat = Math.min(formula.eat, tdee - tef - bmr);

  return {
    tdee,
    formula,
    observedTdee: adaptive.estimatedTdee,
    observedWeight,
    mode: observedWeight >= 0.8 ? 'observed' : observedWeight > 0 ? 'blended' : 'estimated',
    breakdown: { ...formula, bmr, neat: tdee - tef - bmr - eat, eat, tef, total: tdee },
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
