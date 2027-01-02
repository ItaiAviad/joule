/**
 * Follows a body from day to day, from the food log and the scale (a Kalman filter).
 *
 * It keeps four numbers with their uncertainty: tissue (body weight without the daily water swings),
 * water, expenditure, and how much more than usual is eaten on days without a full log. Each day the
 * energy balance says what the tissue should weigh; each weigh-in corrects all four, as much as their
 * uncertainty allows. So water moves the water, a missing log or weigh-in only adds doubt, and the
 * expenditure may change slowly with the season, the training and the weight.
 */
import { addDays, diffDays } from './dates';

export interface EnergyDay {
  /** Energy of a full food day; null when the day has no full log */
  kcal: number | null;
  /** Grams of carbs of a full food day: they bind water */
  carbs: number;
}

export interface EnergyInput {
  /** Morning weights (kg) by date */
  weights: ReadonlyMap<string, number>;
  food: ReadonlyMap<string, EnergyDay>;
  /** First and last morning */
  from: string;
  to: string;
  /** Expenditure before anything is measured, and its usual error */
  priorKcal: number;
  priorError: number;
  /** Energy in one kg of weight change */
  kcalPerKg: number;
}

export interface EnergyState {
  date: string;
  tissueKg: number;
  tissueError: number;
  kcal: number;
  kcalError: number;
}

/** Tuned on simulated people, see `tests/core/simulatedPerson.ts` */
export const MODEL = {
  /** Day-to-day water: size (kg) and how many days it stays */
  waterKg: 0.4,
  waterDays: 4,
  /** Water is further from normal at the start: a new diet empties the glycogen stores */
  startWaterKg: 0.8,
  /** Gut content, clothes, the scale itself */
  scaleKg: 0.35,
  /** Water that stays for weeks looks like tissue */
  tissueDriftKg: 0.025,
  /** How much the expenditure can change from one day to the next */
  driftKcal: 22,
  /** The same when the scale misses in one direction for days: something changed */
  changeKcal: 60,
  changeSign: 4,
  /** Error of one day: share of the logged food, and activity */
  logError: 0.12,
  activityKcal: 150,
  /** A day without a full log: from day to day, and on average */
  unloggedKcal: 450,
  unloggedBiasKcal: 250,
  /** Water that comes with carbs (kg per g a day), a few days later */
  carbWaterKg: 0.005,
  carbDays: 2,
  /** A weigh-in further off than this many standard errors is a typing error, until the next one agrees */
  outlier: 2.6,
};

/**
 * The formula is usually about right, but for some people, and for logs that miss a third of the food,
 * it is far off. Both are tried, and count by how well they predicted the weigh-ins.
 */
const DOUBTS = [
  { error: 1, chance: 0.95 },
  { error: 2.7, chance: 0.05 },
];

/**
 * Expenditure on the last morning and its standard error. `known` is how much of the first doubt the
 * weigh-ins took away, 0 to 1.
 */
export function expenditureOf(input: EnergyInput): { kcal: number; kcalError: number; known: number } {
  const runs = DOUBTS.map(({ error, chance }) => {
    const { states, fit } = followEnergy({ ...input, priorError: input.priorError * error });
    return { ...states[states.length - 1]!, fit: fit + Math.log(chance) };
  });
  const best = Math.max(...runs.map((r) => r.fit));
  const parts = runs.map((r) => Math.exp(r.fit - best));
  const sum = parts.reduce((a, b) => a + b, 0);
  const average = (of: (r: (typeof runs)[number]) => number) => runs.reduce((a, r, i) => a + of(r) * parts[i]!, 0) / sum;
  const kcal = average((r) => r.kcal);
  const doubt = average((r) => r.kcalError ** 2 + (r.kcal - kcal) ** 2);
  const firstDoubt = DOUBTS.reduce((a, { error, chance }) => a + chance * (input.priorError * error) ** 2, 0);
  return { kcal, kcalError: Math.sqrt(doubt), known: Math.max(0, 1 - doubt / firstDoubt) };
}

const N = 4; // tissue, water, expenditure, extra on unlogged days

/** Every morning, and how well it predicted the weigh-ins (log likelihood) */
export function followEnergy({ weights, food, from, to, priorKcal, priorError, kcalPerKg }: EnergyInput): { states: EnergyState[]; fit: number } {
  const m = MODEL;
  const days = diffDays(from, to);
  const first = weights.get(from);
  if (first === undefined || days < 0) return { states: [], fit: 0 };

  const x = [first, 0, priorKcal, 0];
  const P = Array.from({ length: N }, () => new Array<number>(N).fill(0));
  P[0]![0] = m.startWaterKg ** 2 + m.scaleKg ** 2;
  P[1]![1] = m.startWaterKg ** 2;
  // The first weigh-in holds both: what is not water is tissue
  P[0]![1] = P[1]![0] = -(m.startWaterKg ** 2);
  P[2]![2] = priorError ** 2;
  P[3]![3] = m.unloggedBiasKcal ** 2;

  const keepWater = Math.exp(-1 / m.waterDays);
  const newWater = m.waterKg ** 2 * (1 - keepWater ** 2);
  // Without news the expenditure goes back to the prior, as slowly as the daily drift asks for
  const keepKcal = Math.sqrt(Math.max(0, 1 - (m.driftKcal / priorError) ** 2));
  // What is usual at the start: the last logged days before it, else the first ones after it
  const logged = [...food].filter(([, d]) => d.kcal !== null).sort(([a], [b]) => a.localeCompare(b));
  const before = logged.filter(([date]) => date < from);
  const early = (n: number, of: (d: EnergyDay) => number, none: number) => {
    const some = (before.length >= 3 ? before.slice(-n) : logged.slice(0, n)).map(([, d]) => of(d));
    return some.length ? some.reduce((a, b) => a + b, 0) / some.length : none;
  };
  let usual = early(14, (d) => d.kcal!, priorKcal);
  const startCarbs = early(3, (d) => d.carbs, 0);
  let carbs = startCarbs;
  let doubted = 0;
  let oneSided = 0;
  let fit = 0;

  const states: EnergyState[] = [];
  const keep = (date: string) =>
    states.push({
      date,
      tissueKg: x[0]!,
      tissueError: Math.sqrt(P[0]![0]!),
      kcal: x[2]!,
      kcalError: Math.sqrt(P[2]![2]!),
    });
  keep(from);

  for (let i = 0; i < days; i++) {
    const day = food.get(addDays(from, i));
    const full = day && day.kcal !== null ? day : null;
    const eaten = full ? full.kcal! : usual;
    if (full) {
      usual += (eaten - usual) * 0.07;
      carbs += (full.carbs - carbs) * (1 - Math.exp(-1 / m.carbDays));
    }

    // One day on: tissue gains what was eaten and not spent
    const F = [
      [1, 0, -1 / kcalPerKg, full ? 0 : 1 / kcalPerKg],
      [0, keepWater, 0, 0],
      [0, 0, keepKcal, 0],
      [0, 0, 0, 1],
    ];
    const next = [
      x[0]! + (eaten - x[2]! + (full ? 0 : x[3]!)) / kcalPerKg,
      x[1]! * keepWater,
      priorKcal + (x[2]! - priorKcal) * keepKcal,
      x[3]!,
    ];
    const FP = F.map((row) => P.map((_, c) => row.reduce((a, f, k) => a + f * P[k]![c]!, 0)));
    for (let r = 0; r < N; r++) {
      x[r] = next[r]!;
      for (let c = 0; c < N; c++) P[r]![c] = F[c]!.reduce((a, f, k) => a + FP[r]![k]! * f, 0);
    }
    const dayError = full ? Math.hypot(m.logError * eaten, m.activityKcal) : m.unloggedKcal;
    P[0]![0]! += (dayError / kcalPerKg) ** 2 + m.tissueDriftKg ** 2;
    P[1]![1]! += newWater;
    P[2]![2]! += (Math.abs(oneSided) > m.changeSign ? m.changeKcal : m.driftKcal) ** 2;

    const date = addDays(from, i + 1);
    const scale = weights.get(date);
    if (scale !== undefined) {
      const miss = scale - m.carbWaterKg * (carbs - startCarbs) - x[0]! - x[1]!;
      let spread = P[0]![0]! + 2 * P[0]![1]! + P[1]![1]! + m.scaleKg ** 2;
      if (miss ** 2 > m.outlier ** 2 * spread) {
        if (Math.abs(doubted - miss) < 1 + Math.abs(miss) * 0.2 && doubted !== 0) {
          // Twice the same: the weight really jumped (another scale, swelling). That is not energy
          P[0]![0]! += miss ** 2;
          spread += miss ** 2;
          doubted = 0;
        } else {
          doubted = miss;
          spread = miss ** 2 / m.outlier ** 2;
        }
      } else {
        doubted = 0;
        oneSided = oneSided * 0.85 + miss / Math.sqrt(spread);
      }
      fit -= (miss ** 2 / spread + Math.log(spread)) / 2;
      const gain = P.map((row) => (row[0]! + row[1]!) / spread);
      const seen = P[0]!.map((_, c) => P[0]![c]! + P[1]![c]!);
      for (let r = 0; r < N; r++) {
        x[r]! += gain[r]! * miss;
        for (let c = 0; c < N; c++) P[r]![c]! -= gain[r]! * seen[c]!;
      }
    }
    keep(date);
  }
  return { states, fit };
}

/** Energy of pure fat and of lean tissue (kcal per kg), and Forbes' constant (kg): Hall, Int J Obes 2008 */
const FAT_KCAL = 9440;
const LEAN_KCAL = 1820;
const FORBES_KG = 10.4;

/**
 * Energy in one kg of weight change. A lean body changes more muscle and less fat for each kg, so its
 * kg holds less energy; much protein keeps about half of that muscle.
 */
export function kcalPerKgOf(fatKg: number, proteinPerKg: number): number {
  const kept = 1 - 0.5 * Math.min(1, Math.max(0, (proteinPerKg - 0.8) / 0.8));
  const leanPerFat = (FORBES_KG / Math.max(4, fatKg)) * kept;
  return Math.round((FAT_KCAL + LEAN_KCAL * leanPerFat) / (1 + leanPerFat));
}
