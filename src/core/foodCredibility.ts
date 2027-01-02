/**
 * How far the nutrition values of a product can be trusted, from the values alone: energy against
 * the macros, sums that cannot be more than 100 g, and the usual mistakes (see `profileRepair`).
 */
import {
  energyGap,
  energyRange,
  hasMacros,
  inferMissing,
  macroGrams,
  MAX_KCAL,
  MAX_SODIUM,
  repairProfile,
  type Profile,
  type ProfileHints,
} from './profileRepair';

export type { Profile } from './profileRepair';

export interface Assessment {
  /** The values, with clear mistakes put right and missing ones worked out */
  per100g: Profile;
  /** The same without the ones that were worked out: another source may know them */
  listed: Profile;
  /** 0 (useless) to 1 (complete and consistent) */
  score: number;
  /** Energy and the three macros are all there */
  complete: boolean;
}

const CORE = ['calories', 'protein', 'carbs', 'fat'] as const;

export function assessProfile(values: Profile, hints: ProfileHints = {}): Assessment {
  const listed = repairProfile(values, hints);
  const p = inferMissing(listed, hints);
  const { calories, protein, carbs, fat } = p;
  const complete = calories !== undefined && hasMacros(p);
  let score = 1;

  if (calories === undefined) score -= 0.5;
  for (const macro of [protein, carbs, fat]) if (macro === undefined) score -= 0.25;
  // A beer or wine lists its alcohol and energy and nothing else: enough to log
  if (!complete && calories && (p.alcohol ?? 0) * 7 >= 0.4 * calories) score = 0.5;
  const workedOut = CORE.filter((key) => p[key] !== listed[key]);
  // The energy confirms a zero (oil has no carbs), but a value taken from it has no second witness
  if (workedOut.some((key) => key === 'calories' || p[key])) score -= 0.25;
  else if (CORE.some((key) => p[key] !== values[key])) score -= 0.15;
  // The source had an energy that no food has: its other values are not above doubt either
  if (values.calories !== undefined && listed.calories === undefined) score -= 0.15;

  const sum = macroGrams(p);
  const all = [calories, protein, carbs, fat].filter((v): v is number => v !== undefined);
  if (all.some((v) => v < 0) || (calories ?? 0) > MAX_KCAL) score -= 0.7;
  if (sum > 105) score -= 0.6;
  else if (sum + ((p.sodium ?? 0) / 1000) * 2.5 > 108) score -= 0.3;

  if (complete) {
    const gap = energyGap(p, hints.polyols);
    // Alcohol and fruit acids are rarely listed: a drink or sauce with few macros can still be right
    const maybeAlcohol = calories <= 300 && sum < 15 && (fat ?? 0) < 1 && calories > energyRange(p)[1];
    // A small gap is normal: sugar alcohols give less than other carbs, and labels round
    if (gap > 0.08) score -= Math.min(maybeAlcohol ? (sum > 0 ? 0.2 : 0.25) : 0.7, gap * 1.6);
    // Zero is also what people leave in an empty form; water and diet drinks list more than that
    const details = Object.entries(p).filter(([key, v]) => v !== undefined && !CORE.some((c) => c === key));
    if (calories < 1 && sum < 0.5 && details.length === 0) score -= 0.25;
  } else if (calories !== undefined && energyRange(p)[0] > calories * 1.1 + 12) {
    score -= 0.5;
  }

  if ((p.sugar ?? 0) > (carbs ?? 100) + 1) score -= 0.15;
  if ((p.saturatedFat ?? 0) + (p.transFat ?? 0) > (fat ?? 100) + 1) score -= 0.15;
  if ((p.fiber ?? 0) > 100) score -= 0.3;
  if ((p.sodium ?? 0) > MAX_SODIUM) score -= 0.2;

  return { per100g: p, listed, score: all.length === 0 ? 0 : Math.max(0, Math.min(1, score)), complete };
}

/**
 * Whether two profiles describe the same food: energy and macros that both list are close.
 * With fewer than two values in common there is nothing to compare, so the answer is no.
 */
export function profilesAgree(a: Profile, b: Profile): boolean {
  let common = 0;
  for (const key of CORE) {
    const x = a[key];
    const y = b[key];
    if (x === undefined || y === undefined) continue;
    const slack = key === 'calories' ? 12 : 1.5;
    if (Math.abs(x - y) > Math.max(slack, 0.1 * Math.max(x, y))) return false;
    common += 1;
  }
  return common >= 2;
}
