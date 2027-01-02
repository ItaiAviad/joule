import { addDays } from '@/core/dates';
import type { UserProfile, WeightEntry } from '@/types/biometric';
import type { FoodLogEntry } from '@/types/nutrition';

/** Same numbers on each run */
export function random(seed: number) {
  let x = (seed * 7919 + 13) % 2147483647;
  const next = () => (x = (x * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 5; i++) next();
  return { next, normal: () => Math.sqrt(-2 * Math.log(next())) * Math.cos(2 * Math.PI * next()) };
}

export interface Life {
  days: number;
  seed: number;
  /** Eats this much more or less than they burn at the start */
  delta?: number;
  /** Share of days: not logged, logged without the evening, without a weigh-in */
  noLog?: number;
  halfLog?: number;
  noWeigh?: number;
  /** Logs this share of what they eat */
  honesty?: number;
  /** Expenditure changes by this much on day 45 */
  change?: number;
  /** Swelling in kg that goes away in about `swellDays` */
  swelling?: number;
  swellDays?: number;
  /** Day on which a new scale shows 2 kg more */
  newScale?: number;
  cycle?: boolean;
  /** Error of the formula for this person; random without it */
  formulaMiss?: number;
  knowsFat?: boolean;
}

const LAST = '2026-06-30';
export const TODAY = LAST;

/**
 * A body that does more than the app's model: fat and lean tissue (Forbes), glycogen with its water,
 * salt water, gut content, slower burning in a deficit, weekends, and a log with human mistakes.
 * `truth` is the expenditure in the units of this log: what to log to keep the weight.
 */
export function simulatedPerson(formulaOf: (p: UserProfile, kg: number) => number, life: Life) {
  const { days, seed, delta = 0, noLog = 0, halfLog = 0, noWeigh = 0, change = 0 } = life;
  const r = random(seed);
  const male = r.next() < 0.5;
  const kg0 = (male ? 82 : 66) + r.normal() * 10;
  const fatShare = Math.min(0.42, Math.max(0.1, (male ? 0.2 : 0.3) + r.normal() * 0.06));
  const profile: UserProfile = {
    sex: male ? 'male' : 'female', age: 20 + Math.round(r.next() * 35), heightCm: (male ? 178 : 165) + r.normal() * 6,
    bmrFormula: 'auto', activityPreset: 'moderate', dailySteps: 4000 + r.next() * 8000, workoutsPerWeek: Math.round(r.next() * 5),
    eatKcal: 0, tefPercent: 0.1,
    ...(life.knowsFat ? { bodyFatPercent: Math.round(fatShare * 100 + r.normal() * 3) } : {}),
  };
  const honesty = life.honesty ?? 0.8 + r.next() * 0.2;
  // The formula stands for what people log: labs measure about a tenth more
  const base = formulaOf(profile, kg0) / 0.9 + (life.formulaMiss ?? r.normal() * 300);
  const maintenanceCarbs = (base * 0.45) / 4;
  const leanKeeping = 0.4 + r.next() * 0.6;
  const saltPerCarb = 0.4 + r.next() * 0.9;

  let fat = kg0 * fatShare;
  let lean = kg0 - fat;
  let glycogen = 0.45;
  let carbWater = 0;
  let salt = r.normal() * 0.35;
  let activity = r.normal() * 100;
  let gut = 0;
  const weights: WeightEntry[] = [];
  const logs: FoodLogEntry[] = [];
  const truths: number[] = [];
  const tissue: number[] = [];

  for (let d = 0; d <= days; d++) {
    const date = addDays(LAST, d - days);
    const swelling = (life.swelling ?? 0) * Math.exp(-d / (life.swellDays ?? 7));
    const cycle = life.cycle ? 0.5 * Math.sin((2 * Math.PI * d) / 28 + seed) : 0;
    const shown = fat + lean + glycogen * 3.7 - 0.45 * 3.7 + carbWater + salt + gut + swelling + cycle + r.normal() * 0.2 + (life.newScale !== undefined && d >= life.newScale ? 2 : 0);
    tissue.push(fat + lean);
    if (d === 0 || d === days || r.next() >= noWeigh) {
      weights.push({ id: `w${d}`, date, weightKg: Math.round(shown * 10) / 10, createdAt: `${date}T07:00:00Z` });
    }
    if (d === days) break;

    const weekend = d % 7 >= 5 ? 0.18 : -0.072;
    const plan = base + delta + (d >= 45 && delta === 0 ? change : 0);
    const eaten = Math.max(700, plan * (1 + weekend + r.normal() * 0.13));
    const carbs = ((eaten * (delta < 0 ? 0.35 : 0.45)) / 4) * (1 + r.normal() * 0.15);
    activity = activity * Math.exp(-1 / 30) + r.normal() * 100 * Math.sqrt(1 - Math.exp(-2 / 30));
    const slow =
      base + activity + (d >= 45 ? change : 0) + 22 * (fat + lean - kg0) + 0.15 * (plan - base);
    const burned = slow + 0.1 * (eaten - plan) + r.normal() * 150;
    truths.push(slow - (1 - honesty) * plan);

    const balance = eaten - burned;
    const leanPerFat = (10.4 / fat) * leanKeeping;
    const gained = balance / (9440 + 1820 * leanPerFat);
    fat += gained;
    lean += gained * leanPerFat;
    const carbShare = carbs / maintenanceCarbs;
    glycogen += (0.45 * Math.sqrt(carbShare) - glycogen) * 0.5;
    carbWater += (saltPerCarb * (carbShare - 1) - carbWater) * 0.3;
    salt = salt * Math.exp(-1 / 3) + r.normal() * 0.4 * Math.sqrt(1 - Math.exp(-2 / 3));
    gut = (0.35 * (eaten - plan)) / 1000 + r.normal() * 0.2;

    if (r.next() < noLog) continue;
    const half = r.next() < halfLog;
    for (const [hour, share] of [[9, 0.25], [13, 0.35], [20, 0.4]] as const) {
      if (half && hour === 20) continue;
      const part = share * honesty * (1 + r.normal() * 0.12);
      logs.push({
        id: `l${d}-${hour}`, date, hour, minute: 0, foodId: 'f', foodName: 'Meal', source: 'local', servingLabel: 'g', quantity: 1, grams: 1,
        nutrients: { calories: eaten * part, protein: 1.6 * kg0 * share, carbs: carbs * part, fat: 20, fiber: 8 }, createdAt: `${date}T12:00:00Z`,
      });
    }
  }
  const last = truths.slice(-14);
  return { profile, weights, logs, truth: last.reduce((a, b) => a + b, 0) / last.length, tissueKg: tissue[tissue.length - 1]!, tissue };
}
