/**
 * Puts right what a source wrote wrongly, and works out what it left out. Only arithmetic: a value
 * changes when exactly one usual mistake explains it, and stays open when nothing does.
 */
import type { NutrientProfile } from '../types/nutrition';

export type Profile = Partial<NutrientProfile>;
type Key = keyof NutrientProfile;

/** What else the source says about the product */
export interface ProfileHints {
  servingGrams?: number;
  /** Sugar alcohols in 100 g: a part of the carbs that gives little energy */
  polyols?: number;
  /** US labels count fiber as carbs; European and Israeli ones list it beside them */
  fiberInCarbs?: boolean;
}

const KJ_PER_KCAL = 4.184;
/** Pure fat has 900 kcal; labels round up a little */
export const MAX_KCAL = 905;
/** Pure salt has 38,758 mg of sodium in 100 g */
export const MAX_SODIUM = 40_000;
const MACROS = ['protein', 'carbs', 'fat'] as const;
const KCAL_PER_GRAM = { protein: 4, carbs: 4, fat: 9 };

export const hasMacros = (p: Profile) => MACROS.every((key) => p[key] !== undefined);
export const macroGrams = (p: Profile) => (p.protein ?? 0) + (p.carbs ?? 0) + (p.fat ?? 0);

/** Lowest and highest energy the macros can give: fiber is a part of the carbs on some labels only */
export function energyRange(p: Profile, polyols = 0): [number, number] {
  const { protein = 0, carbs = 0, fat = 0, fiber = 0, alcohol = 0 } = p;
  const rest = 4 * protein + 9 * fat + 7 * alcohol;
  const weak = Math.max(fiber, 0) + polyols;
  return [rest + 4 * Math.max(0, carbs - weak), rest + 4 * carbs + 2 * fiber];
}

/** Sweets and gum without sugar: the carbs are polyols with 2.4 kcal, also when nobody says so */
function isPolyolSweet(p: Profile): boolean {
  const { calories = 0, protein = 0, carbs = 0, fat = 0, fiber = 0, sugar } = p;
  if (sugar === undefined || protein + fat > 5) return false;
  const energy = 4 * protein + 9 * fat + 4 * sugar + 2.4 * Math.max(0, carbs - sugar - fiber);
  return energy > 20 && Math.abs(calories - energy) <= 0.08 * energy;
}

/** Share by which the energy is outside what the macros allow; 0 when it fits */
export function energyGap(p: Profile, polyols = 0): number {
  const [low, high] = energyRange(p, polyols);
  const kcal = p.calories ?? 0;
  const off = Math.max(0, low - kcal, kcal - high);
  return off <= 12 || isPolyolSweet(p) ? 0 : off / Math.max(kcal, high, 40);
}

const scaled = (p: Profile, factor: number): Profile =>
  Object.fromEntries(
    Object.entries(p).map(([key, v]) => [key, key === 'calories' || v === undefined ? v : v * factor])
  ) as Profile;

/** The energy that the macros give */
const macroEnergy = (p: Profile, hints: ProfileHints) => {
  const { protein = 0, carbs = 0, fat = 0, fiber = 0, alcohol = 0 } = p;
  return 4 * protein + 4 * carbs + 9 * fat + 7 * alcohol + (hints.fiberInCarbs ? 0 : 2 * fiber);
};

/** Energy and macros that contradict each other, when only one usual mistake can be the reason */
function fixEnergy(p: Profile, hints: ProfileHints): Profile {
  const kcal = p.calories;
  if (!kcal || !hasMacros(p) || energyGap(p, hints.polyols) <= 0.2) return p;
  // Close to what this kind of label would say, or another mistake is as likely
  const fits = (t: Profile) => {
    const energy = t.calories ?? 0;
    const to = macroEnergy(t, hints);
    const from = to - 4 * (hints.polyols ?? 0) - (hints.fiberInCarbs ? 4 : 2) * (t.fiber ?? 0);
    return energy <= MAX_KCAL && macroGrams(t) <= 105 && energy >= from * 0.93 - 1 && energy <= to * 1.07 + 1;
  };
  const serving = hints.servingGrams ?? 0;
  const mistakes = [
    { ...p, calories: kcal / 10 }, // the decimal point is lost
    // Energy for 100 g, everything else for one serving
    ...(serving >= 5 && serving <= 90 ? [scaled(p, 100 / serving)] : []),
    // kJ written as kcal, or divided twice; American labels have no kJ
    ...(hints.fiberInCarbs
      ? []
      : [kcal / KJ_PER_KCAL, kcal * KJ_PER_KCAL].map((v) => ({ ...p, calories: Math.round(v) }))),
  ];
  // With almost no macros nearly every mistake fits
  const explanations = macroEnergy(p, hints) < 20 ? [] : mistakes.filter(fits);
  if (explanations.length === 1) return explanations[0]!;
  // No food has so much energy, so the energy is the wrong one and the macros give it
  const nonsense = kcal > MAX_KCAL && explanations.length === 0 && macroGrams(p) <= 105;
  return nonsense ? { ...p, calories: undefined } : p;
}

/** Repairs of one source; the same object when there is nothing to put right */
export function repairProfile(values: Profile, hints: ProfileHints = {}): Profile {
  let p = fixEnergy(values, hints);
  const { sodium, calories = 0 } = p;
  if (sodium !== undefined && sodium > MAX_SODIUM) p = { ...p, sodium: sodium / 1000 };
  // Grams written as milligrams, by a factor that differs: an empty field is better
  else if (sodium && sodium < 1.5 && calories > 50) p = { ...p, sodium: undefined };
  return p;
}

/**
 * What the energy says about the missing values: the energy from three macros, one macro from the
 * rest of the energy, or zero for all missing macros when no energy is left for them (oil, fish).
 */
export function inferMissing(p: Profile, hints: ProfileHints = {}): Profile {
  const missing = MACROS.filter((key) => p[key] === undefined);
  if (p.calories === undefined) {
    return missing.length === 0 ? { ...p, calories: macroEnergy(p, hints) } : p;
  }
  if (missing.length === 0 || (missing.length === 3 && !p.calories)) return p;
  const rest = p.calories - macroEnergy(p, hints);
  const slack = Math.max(5, 0.02 * p.calories);
  const known = { sugar: p.sugar ?? 0, saturatedFat: p.saturatedFat ?? 0 };
  const withValue = (value: number): Profile => {
    const next = { ...p };
    for (const key of missing) next[key] = value;
    const broken = known.sugar > (next.carbs ?? 0) + 1 || known.saturatedFat > (next.fat ?? 0) + 1;
    return broken || macroGrams(next) > 102 ? p : next;
  };
  if (Math.abs(rest) <= slack) return withValue(0);
  const only = missing.length === 1 && rest > 0 ? missing[0] : undefined;
  return only ? withValue(rest / KCAL_PER_GRAM[only]) : p;
}

const PART_OF: [Key, Key][] = [
  ['sugar', 'carbs'],
  ['addedSugar', 'sugar'],
  ['saturatedFat', 'fat'],
  ['transFat', 'fat'],
  ['monounsaturatedFat', 'fat'],
  ['polyunsaturatedFat', 'fat'],
];

/** Without the details that cannot be right: a part that is larger than the whole */
export function dropImpossible(values: Profile): Profile {
  const p = { ...values };
  for (const [part, whole] of PART_OF) {
    const most = p[whole];
    if (most !== undefined && (p[part] ?? 0) > most * 1.1 + 1) delete p[part];
  }
  return p;
}
