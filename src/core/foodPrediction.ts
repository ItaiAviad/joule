import { diffDays, toDateKey } from './dates';
import type { FoodItem, FoodLogEntry } from '@/types/nutrition';

export interface PredictionOptions {
  /** Target logging hour (0..23) for time-of-day affinity */
  targetHour: number;
  /** Whether to boost foods typically eaten near targetHour (default true) */
  useTimeOfDay?: boolean;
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

/**
 * Rank foods by recency-weighted frequency with optional time-of-day affinity.
 * Recent days carry exponentially more weight; entries older than maxAgeDays are cut off.
 */
export function rankPredictedFoods(
  foodLogs: FoodLogEntry[],
  opts: PredictionOptions
): PredictedFoodRank[] {
  const {
    targetHour,
    useTimeOfDay = true,
    halfLifeDays = 7,
    maxAgeDays = 180,
    todayKey = toDateKey(),
  } = opts;

  const decayRate = Math.LN2 / Math.max(1, halfLifeDays);
  const scores = new Map<string, { score: number; lastEntry: FoodLogEntry }>();

  const sorted = [...foodLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  for (const log of sorted) {
    if (log.source === 'quick') continue;
    const ageDays = Math.max(0, diffDays(log.date, todayKey));
    if (ageDays > maxAgeDays) continue;

    // Exponential recency weight: today = 1.0, 7d ago = 0.5, 14d ago = 0.25...
    const recencyWeight = Math.exp(-decayRate * ageDays);

    // Optional Gaussian time-of-day boost (sigma = 2.2 hours)
    let timeMultiplier = 1;
    if (useTimeOfDay) {
      const hDist = circularHourDistance(log.hour, targetHour);
      timeMultiplier = 1 + 1.6 * Math.exp(-(hDist * hDist) / (2 * 2.2 * 2.2));
    }

    const contribution = recencyWeight * timeMultiplier;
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
export function usualFoods(foodLogs: FoodLogEntry[], opts: PredictionOptions): Map<string, number> {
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
