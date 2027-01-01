/**
 * How far the nutrition values of a product can be trusted, from the values alone: energy against
 * the macros, sums that cannot be more than 100 g, and the usual unit mistakes.
 */
import type { NutrientProfile } from '../types/nutrition';

export type Profile = Partial<NutrientProfile>;

export interface Assessment {
  /** The values, with clear unit mistakes put right */
  per100g: Profile;
  /** 0 (useless) to 1 (complete and consistent) */
  score: number;
  /** Energy and the three macros are all there */
  complete: boolean;
}

const KJ_PER_KCAL = 4.184;
/** Pure fat has 900 kcal; labels round up a little */
const MAX_KCAL = 905;
/** Pure salt has 38,758 mg of sodium in 100 g */
const MAX_SODIUM = 40_000;

const near = (a: number, b: number, share: number) => Math.abs(a - b) <= Math.abs(b) * share;

/** Lowest and highest energy the macros can give: fiber is a part of the carbs on some labels only */
function energyRange(p: Profile): [number, number] {
  const { protein = 0, carbs = 0, fat = 0, fiber = 0, alcohol = 0 } = p;
  const rest = 4 * protein + 9 * fat + 7 * alcohol;
  return [rest + 4 * Math.max(0, carbs - fiber), rest + 4 * carbs + 2 * fiber];
}

/** Share by which the energy is outside what the macros allow; 0 when it fits */
function energyGap(p: Profile): number {
  const [low, high] = energyRange(p);
  const kcal = p.calories ?? 0;
  const off = Math.max(0, low - kcal, kcal - high);
  return off <= 12 ? 0 : off / Math.max(kcal, high, 40);
}

const hasMacros = (p: Profile) =>
  p.protein !== undefined && p.carbs !== undefined && p.fat !== undefined;

/** Puts right what can only be a wrong unit: kJ written as kcal, kcal as kJ, sodium in the wrong unit. */
export function fixUnits(values: Profile): Profile {
  const p = { ...values };
  if (hasMacros(p) && p.calories !== undefined && p.calories > 0) {
    const middle = (energyRange(p)[0] + energyRange(p)[1]) / 2;
    if (middle > 20 && energyGap(p) > 0.2) {
      if (near(p.calories / KJ_PER_KCAL, middle, 0.12)) p.calories = Math.round(p.calories / KJ_PER_KCAL);
      else if (near(p.calories * KJ_PER_KCAL, middle, 0.12)) p.calories = Math.round(p.calories * KJ_PER_KCAL);
    }
  }
  if (p.sodium !== undefined && p.sodium > MAX_SODIUM) p.sodium = Math.round(p.sodium / 1000);
  return p;
}

export function assessProfile(values: Profile): Assessment {
  const p = fixUnits(values);
  const { calories, protein, carbs, fat } = p;
  const complete = calories !== undefined && hasMacros(p);
  let score = 1;

  if (calories === undefined) score -= 0.5;
  for (const macro of [protein, carbs, fat]) if (macro === undefined) score -= 0.25;
  if (p.calories !== values.calories) score -= 0.15;

  const sum = (protein ?? 0) + (carbs ?? 0) + (fat ?? 0);
  const all = [calories, protein, carbs, fat].filter((v): v is number => v !== undefined);
  if (all.some((v) => v < 0) || (calories ?? 0) > MAX_KCAL) score -= 0.7;
  if (sum > 105) score -= 0.6;
  else if (sum + ((p.sodium ?? 0) / 1000) * 2.5 > 108) score -= 0.3;

  if (complete) {
    const gap = energyGap(p);
    // Alcohol is rarely listed: a drink with few macros and some energy can still be right
    const maybeAlcohol = calories <= 300 && sum < 15 && (fat ?? 0) < 1 && calories > energyRange(p)[1];
    // A small gap is normal: sugar alcohols give less than other carbs, and labels round
    if (gap > 0.08) score -= Math.min(maybeAlcohol ? 0.25 : 0.7, gap * 1.6);
    // Water and diet drinks are really zero, but zero is also what people leave in an empty form
    if (calories === 0 && sum === 0) score -= 0.25;
  } else if (calories !== undefined && energyRange(p)[0] > calories * 1.1 + 12) {
    score -= 0.5;
  }

  if ((p.sugar ?? 0) > (carbs ?? 100) + 1) score -= 0.15;
  if ((p.saturatedFat ?? 0) + (p.transFat ?? 0) > (fat ?? 100) + 1) score -= 0.15;
  if ((p.fiber ?? 0) > 100) score -= 0.3;
  if ((p.sodium ?? 0) > MAX_SODIUM) score -= 0.2;

  return { per100g: p, score: all.length === 0 ? 0 : Math.max(0, Math.min(1, score)), complete };
}

/**
 * Whether two profiles describe the same food: energy and macros that both list are close.
 * With fewer than two values in common there is nothing to compare, so the answer is no.
 */
export function profilesAgree(a: Profile, b: Profile): boolean {
  const keys = ['calories', 'protein', 'carbs', 'fat'] as const;
  let common = 0;
  for (const key of keys) {
    const x = a[key];
    const y = b[key];
    if (x === undefined || y === undefined) continue;
    const slack = key === 'calories' ? 12 : 1.5;
    if (Math.abs(x - y) > Math.max(slack, 0.1 * Math.max(x, y))) return false;
    common += 1;
  }
  return common >= 2;
}
