import { diffDays, fromDateKey, toDateKey } from './dates';
import type { FoodOrder, UserProfile } from '@/types/biometric';
import type { FoodItem, FoodLogEntry } from '@/types/nutrition';

export const foodOrderOf = (profile: Pick<UserProfile, 'foodOrder' | 'timeOfDayPrediction'>): FoodOrder =>
  profile.foodOrder ?? (profile.timeOfDayPrediction === false ? 'recent' : 'frequent');

export interface PredictionOptions {
  /** Target logging hour (0..23) for time-of-day affinity */
  targetHour: number;
  /** Day that is logged, YYYY-MM-DD (defaults to today), for its day of the week */
  targetDate?: string;
  /** `recent`: only the time of the last log counts (default `frequent`) */
  order?: FoodOrder;
  /** Exponential recency decay half-life in days (default 7) */
  halfLifeDays?: number;
  /** Hard cutoff: logs older than this many days are ignored (default 180) */
  maxAgeDays?: number;
  /** Reference date key YYYY-MM-DD (defaults to today) */
  todayKey?: string;
}

export interface PredictedFoodRank {
  foodId: string;
  score: number;
  lastEntry: FoodLogEntry;
}

/** Circular distance in hours on a 24h clock (0..12) */
function circularHourDistance(a: number, b: number): number {
  const diff = Math.abs(a - b) % 24;
  return Math.min(diff, 24 - diff);
}

const weekday = (dateKey: string) => fromDateKey(dateKey).getDay();

/** Width of a meal time in hours: food logged this far from the hour still counts well */
const HOUR_SIGMA = 2.2;
/** Habits of one day of the week show only once a week, so they fade slower */
const WEEKDAY_HALF_LIFE = 35;
/** With this many logged days of the same weekday near the hour, that day counts in full */
const WEEKDAY_SURE = 4;
const WEEKDAY_MIN = 2;
const WEEKDAY_WEIGHT = 5;
/** The six other days have more logs together, so they step back */
const OTHER_DAYS_LESS = 0.75;

/**
 * Rank foods by recency-weighted frequency at that time of day, or the last logged first.
 * Recent days carry exponentially more weight; entries older than maxAgeDays are cut off.
 * Foods of the same day of the week at that hour get more weight when enough such days are logged;
 * until then only the hour counts.
 */
export function rankPredictedFoods(
  foodLogs: FoodLogEntry[],
  opts: PredictionOptions
): PredictedFoodRank[] {
  const {
    targetHour,
    order = 'frequent',
    halfLifeDays = 7,
    maxAgeDays = 180,
    todayKey = toDateKey(),
    targetDate = todayKey,
  } = opts;

  const decayRate = Math.LN2 / Math.max(1, halfLifeDays);
  const scores = new Map<string, { score: number; lastEntry: FoodLogEntry }>();

  // Once per day, not once per food: after two years of logs this runs for ten thousand of them
  const targetWeekday = weekday(targetDate);
  const ages = new Map<string, number>();
  const ageOf = (date: string) => {
    let age = ages.get(date);
    if (age === undefined) ages.set(date, (age = Math.max(0, diffDays(date, todayKey))));
    return age;
  };
  const sameWeekday = new Map<string, boolean>();
  const onSameWeekday = (date: string) => {
    let same = sameWeekday.get(date);
    if (same === undefined) sameWeekday.set(date, (same = weekday(date) === targetWeekday));
    return same;
  };
  const sorted = foodLogs
    .filter((l) => l.source !== 'quick' && ageOf(l.date) <= maxAgeDays)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));

  if (order === 'recent') {
    const last = new Map<string, FoodLogEntry>();
    for (const log of sorted) if (!last.has(log.foodId)) last.set(log.foodId, log);
    return [...last].map(([foodId, lastEntry], i) => ({ foodId, score: -i, lastEntry }));
  }

  const closeness = (hour: number) => {
    const distance = circularHourDistance(hour, targetHour);
    return Math.exp(-(distance * distance) / (2 * HOUR_SIGMA * HOUR_SIGMA));
  };
  const likeDays = new Set(
    sorted
      .filter(
        (l) =>
          l.date !== targetDate && circularHourDistance(l.hour, targetHour) <= HOUR_SIGMA && onSameWeekday(l.date)
      )
      .map((l) => l.date)
  ).size;
  /** 0 to 1: how well this day of the week is known */
  const sureness = likeDays < WEEKDAY_MIN ? 0 : Math.min(1, likeDays / WEEKDAY_SURE);

  for (const log of sorted) {
    const ageDays = ageOf(log.date);
    // Exponential recency weight: today = 1.0, 7d ago = 0.5, 14d ago = 0.25...
    const recencyWeight = Math.exp(-decayRate * ageDays);

    const near = closeness(log.hour);
    let contribution = recencyWeight * (0.5 + 3 * near);
    if (sureness > 0) {
      if (onSameWeekday(log.date)) {
        contribution += WEEKDAY_WEIGHT * sureness * near * Math.exp((-Math.LN2 * ageDays) / WEEKDAY_HALF_LIFE);
      } else {
        contribution *= 1 - OTHER_DAYS_LESS * sureness;
      }
    }

    const prev = scores.get(log.foodId);
    scores.set(log.foodId, {
      score: (prev?.score ?? 0) + contribution,
      lastEntry: prev?.lastEntry ?? log,
    });
  }

  return Array.from(scores.entries())
    .map(([foodId, data]) => ({ foodId, score: data.score, lastEntry: data.lastEntry }))
    .sort((a, b) => b.score - a.score);
}

/** Logged foods in the order of `ranks`, then the others: newest first, then by name. */
export function byUse(foods: FoodItem[], ranks: PredictedFoodRank[]): FoodItem[] {
  const place = new Map(ranks.map((r, i) => [r.foodId, i]));
  const of = (f: FoodItem) => place.get(f.id) ?? ranks.length;
  return [...foods].sort(
    (a, b) => of(a) - of(b) || b.updatedAt.localeCompare(a.updatedAt) || a.name.localeCompare(b.name)
  );
}

const USUAL_DAYS = 45;
const DAYS_PER_REPEAT = 15;
const MAX_USUAL_DAYS = 180;

/**
 * Foods the user still eats, with their `rankPredictedFoods` score. A food eaten once counts for
 * 45 days. Each more day it was eaten keeps it 15 days longer, so a habit survives a break.
 */
export function usualFoods(foodLogs: FoodLogEntry[], opts: Omit<PredictionOptions, 'order'>): Map<string, number> {
  const todayKey = opts.todayKey ?? toDateKey();
  const days = new Map<string, Set<string>>();
  for (const log of foodLogs) {
    if (log.source === 'quick') continue;
    const seen = days.get(log.foodId) ?? new Set();
    days.set(log.foodId, seen.add(log.date));
  }
  const usual = new Map<string, number>();
  for (const { foodId, score } of rankPredictedFoods(foodLogs, opts)) {
    const dates = [...days.get(foodId)!].sort();
    const window = Math.min(MAX_USUAL_DAYS, USUAL_DAYS + (dates.length - 1) * DAYS_PER_REPEAT);
    if (diffDays(dates[dates.length - 1]!, todayKey) <= window) usual.set(foodId, score);
  }
  return usual;
}
