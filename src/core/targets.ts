import type { DailyTargets, PastTargets } from '@/types/nutrition';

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
