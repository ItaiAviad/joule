import { APP_CONFIG } from '@/config/app';
import { addDays, computeAgeFromBirthDate, diffDays, toDateKey } from './dates';
import { expenditureOf, kcalPerKgOf, type EnergyDay } from './energyBalance';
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
    const gap = Math.max(1, diffDays(prevDate, e.date));
    // No body changes this much in two weeks: a typing error, until the next weigh-in says the same
    const jump = gap <= 14 && Math.abs(e.weightKg - prevTrend) > 0.15 * prevTrend;
    const again = jump && Math.abs(e.weightKg - sorted[i - 1]!.weightKg) < 0.05 * e.weightKg;
    if (again) prevTrend = e.weightKg;
    else if (!jump) {
      const effAlpha = 1 - Math.pow(1 - alpha, Math.min(gap, 7));
      prevTrend = prevTrend + effAlpha * (e.weightKg - prevTrend);
    }
    if (!jump || again) prevDate = e.date;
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
/** Less data than this gives no measurement; just above it the formulas still count most */
const MIN_SPAN_DAYS = 7;
const MIN_WEIGH_INS = 4;
const MIN_FOOD_DAYS = 5;
/** Older days say nothing more about today, and after a long break without a scale it starts again */
const HISTORY_DAYS = 365;
const LONG_BREAK_DAYS = 60;
/** Usual daily scatter of the scale (kg), counted as this many weigh-ins until the user's own scatter is known */
const SCALE_NOISE_KG = 0.6;
const SCALE_NOISE_WEIGH_INS = 10;
/** Usual error of the formula total for one person */
const FORMULA_ERROR_KCAL = 300;
/** Usual error of the energy in one kg of weight change */
const KG_ENERGY_ERROR = 0.1;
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

interface FoodDay extends EnergyDay {
  protein: number;
}

const middle = (sorted: number[], share: number) => sorted[Math.floor(sorted.length * share)] ?? 0;
const ascending = (a: number, b: number) => a - b;

/**
 * The food of each day before `before`. People forget to log: `kcal` is null on a day far below the
 * days around it or below half of BMR, on a lighter day without the usual evening food, and on a day
 * with a typing error of several times the usual.
 */
function foodDays(foodLogs: FoodLogEntry[], from: string, before: string, bmr: number): Map<string, FoodDay> {
  const sums = new Map<string, { kcal: number; carbs: number; protein: number; lastHour: number }>();
  for (const { date, hour, nutrients } of foodLogs) {
    if (date < from || date >= before) continue;
    const day = sums.get(date) ?? { kcal: 0, carbs: 0, protein: 0, lastHour: 0 };
    day.kcal += nutrients.calories;
    day.carbs += nutrients.carbs;
    day.protein += nutrients.protein;
    day.lastHour = Math.max(day.lastHour, hour);
    sums.set(date, day);
  }
  const dates = [...sums.keys()].sort();
  const result = new Map<string, FoodDay>();
  dates.forEach((date, i) => {
    const day = sums.get(date)!;
    // The logged days around it: what is usual changes with a diet
    const near = dates.slice(Math.max(0, i - 14), i + 15).map((d) => sums.get(d)!);
    const sizes = near.map((d) => d.kcal).filter((kcal) => kcal >= 400).sort(ascending);
    // The upper quartile stays a full day even when most days are half logged
    const usual = middle(sizes, 0.75);
    const noEvening =
      day.kcal < 0.85 * middle(sizes, 0.5) && day.lastHour <= middle(near.map((d) => d.lastHour).sort(ascending), 0.5) - 4;
    const full = day.kcal >= Math.max(400, usual / 2, bmr / 2) && day.kcal <= 3 * usual && !noEvening;
    result.set(date, { kcal: full ? day.kcal : null, carbs: day.carbs, protein: day.protein });
  });
  return result;
}

/** Body fat from height, weight, age and sex (Deurenberg), for users who did not give theirs */
function bodyFatPercent(profile: UserProfile, weightKg: number): number {
  if (profile.bodyFatPercent !== undefined) return profile.bodyFatPercent;
  const bmi = weightKg / ((profile.heightCm ?? 175) / 100) ** 2;
  const age = computeAgeFromBirthDate(profile.birthDate) ?? profile.age ?? 28;
  return Math.min(50, Math.max(8, 1.2 * bmi + 0.23 * age - (profile.sex === 'female' ? 0 : 10.8) - 5.4));
}

/** First weigh-in of the time that counts: not longer ago than a year, and after the last long break */
function measuredFrom(dates: string[], todayKey: string): string | undefined {
  const recent = dates.filter((d) => d >= addDays(todayKey, -HISTORY_DAYS));
  let start = recent[0];
  recent.forEach((d, i) => {
    if (i > 0 && diffDays(recent[i - 1]!, d) > LONG_BREAK_DAYS) start = d;
  });
  return start;
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/**
 * What the food log and the scale say about the expenditure: `followEnergy` goes through every day,
 * starting from the formula. `share` is how much of the formula's doubt the measurement took away.
 */
function measure(
  profile: UserProfile,
  trend: TrendWeightPoint[],
  foodLogs: FoodLogEntry[],
  todayKey: string,
  formula: FormulaTdeeBreakdown
): { kcal: number; share: number; adaptive: AdaptiveTdeeResult } {
  const points = trend.filter((p) => p.date <= todayKey);
  const from = measuredFrom(points.map((p) => p.date), todayKey);
  // Food of the two weeks before the first weigh-in tells what is usual
  const food = foodDays(foodLogs, addDays(from ?? todayKey, -14), todayKey, formula.bmr);
  const weighIns = points.filter((p) => from !== undefined && p.date >= from);
  const last = weighIns[weighIns.length - 1]?.date;
  // Food before the first weigh-in and after the last one shows on no scale
  const full = [...food].filter(([date, d]) => d.kcal !== null && date >= from! && date < last!).map(([, d]) => d);

  const pending = (note: string) => ({
    kcal: formula.total,
    share: 0,
    adaptive: { errorKcal: null, foodDays: full.length, avgIntakeKcal: null, note },
  });
  if (!from || !last || weighIns.length < MIN_WEIGH_INS || diffDays(from, last) < MIN_SPAN_DAYS) {
    const logged = [...food.values()].filter((d) => d.kcal !== null).length;
    if (logged < MIN_FOOD_DAYS) return pending(`Measured after ${MIN_FOOD_DAYS} full food days (${logged} logged)`);
    return pending(`Measured after ${MIN_WEIGH_INS} weigh-ins over ${MIN_SPAN_DAYS} days`);
  }
  if (full.length < MIN_FOOD_DAYS) {
    return pending(`Measured after ${MIN_FOOD_DAYS} full food days (${full.length} logged)`);
  }

  const weightKg = weighIns[weighIns.length - 1]!.trendKg;
  const kcalPerKg = kcalPerKgOf(
    (weightKg * bodyFatPercent(profile, weightKg)) / 100,
    mean(full.map((d) => d.protein)) / weightKg
  );
  const { kcal, kcalError, known } = expenditureOf({
    weights: new Map(weighIns.map((p) => [p.date, p.scaleKg])),
    food,
    from,
    to: todayKey,
    priorKcal: formula.total,
    priorError: FORMULA_ERROR_KCAL,
    kcalPerKg,
  });
  const recent = full.slice(-WINDOW_DAYS).map((d) => d.kcal!);
  const eaten = mean(recent);
  return {
    kcal: Math.max(800, Math.min(7000, kcal)),
    share: known,
    adaptive: {
      errorKcal: Math.round(Math.hypot(kcalError, KG_ENERGY_ERROR * (eaten - kcal))),
      foodDays: full.length,
      avgIntakeKcal: Math.round(eaten),
      note: `From ${full.length} full food days and ${weighIns.length} weigh-ins`,
    },
  };
}

/**
 * Smart Unified TDEE + Reverse Decomposition:
 * 1. Formula TDEE from all user inputs (weight, BF%, steps, workouts).
 * 2. The food log and the scale move it, as much as they can prove (`core/energyBalance`).
 * 3. BMR, EAT and TEF keep their size and NEAT takes the rest, so the parts always add up to the total.
 */
export function computeSmartTdee(
  profile: UserProfile,
  weightEntries: WeightEntry[],
  foodLogs: FoodLogEntry[],
  todayKey: string = toDateKey()
): SmartTdeeResult | null {
  const trend = computeWeightTrend(weightEntries);
  const formula = computeFormulaTdee(profile, trend[trend.length - 1]?.trendKg);
  if (!formula) return null;

  const { kcal, share, adaptive } = measure(profile, trend, foodLogs, todayKey, formula);
  const tdee = Math.round(kcal);
  const tefRate = Math.max(0, Math.min(0.25, profile.tefPercent ?? APP_CONFIG.defaults.tefPercent));
  const tef = Math.round((adaptive.avgIntakeKcal ?? tdee) * tefRate);
  // A measured total can be too small for all parts
  const bmr = Math.max(0, Math.min(formula.bmr, tdee - tef));
  const eat = Math.min(formula.eat, tdee - tef - bmr);

  return {
    tdee,
    formula,
    observedWeight: Math.round(share * 100) / 100,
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
