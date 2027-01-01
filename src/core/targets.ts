import { addDays } from './dates';
import type { DailyTargets, NutrientProfile, PastTargets } from '@/types/nutrition';

/** The targets that were in use on a day. Today and later days use the current ones. */
export function targetsOn(date: string, current: DailyTargets, past: readonly PastTargets[]): DailyTargets {
  return past.find((p) => date < p.until)?.targets ?? current;
}

/**
 * Keeps the old targets for the days before today. Only the first change of a day counts:
 * the numbers typed on the way to the final one never applied to a whole day.
 */
export function archiveTargets(
  today: string,
  current: DailyTargets,
  past: readonly PastTargets[]
): readonly PastTargets[] {
  return past.some((p) => p.until >= today) ? past : [...past, { until: today, targets: current }];
}

/** Changes the targets of one day before today. The days around it keep theirs. */
export function setTargetsOn(
  date: string,
  targets: DailyTargets,
  current: DailyTargets,
  past: readonly PastTargets[]
): readonly PastTargets[] {
  const before = targetsOn(date, current, past);
  const next = addDays(date, 1);
  return [
    ...past.filter((p) => p.until !== date && p.until !== next),
    past.find((p) => p.until === date) ?? { until: date, targets: before },
    { until: next, targets },
  ].sort((a, b) => a.until.localeCompare(b.until));
}

/** Calories of the macro targets together */
export const macroCalories = (t: DailyTargets): number => Math.round(t.protein * 4 + t.carbs * 4 + t.fat * 9);

/**
 * Targets with one number changed. Calories follow the macros until the user gives them a number
 * of their own. 0 clears the target of any other nutrient, which then uses its reference again.
 */
export function withTarget(targets: DailyTargets, key: keyof NutrientProfile, value: number): DailyTargets {
  if (key === 'calories') return { ...targets, calories: value };
  if (key === 'protein' || key === 'carbs' || key === 'fat') {
    const next = { ...targets, [key]: value };
    return targets.calories === macroCalories(targets) ? { ...next, calories: macroCalories(next) } : next;
  }
  if (key === 'fiber') return { ...targets, fiber: value || undefined };
  const other = { ...targets.other, [key]: value };
  if (!value) delete other[key];
  return { ...targets, other };
}
