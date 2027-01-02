import type { TrackableNutrientKey } from '@/core/nutrientsCatalog';
import type { NavTabId } from '@/types/navigation';
import type { BodyWeightUnitId, UnitSystem } from '@/core/units';

export type BiologicalSex = 'male' | 'female';

export type ActivityPreset =
  | 'sedentary'
  | 'light'
  | 'moderate'
  | 'active'
  | 'very_active'
  | 'custom';

/** What the user eats at this hour and day of the week first, or what was logged last */
export type FoodOrder = 'frequent' | 'recent';

export interface UserProfile {
  sex?: BiologicalSex;
  /** Date of birth (YYYY-MM-DD); used to compute live age */
  birthDate?: string;
  /** Legacy numeric age fallback if birthDate is unset */
  age?: number;
  heightCm?: number;
  /** Optional body fat percentage (3..60); enables Katch-McArdle BMR */
  bodyFatPercent?: number;
  /** Preferred BMR equation */
  bmrFormula: 'auto' | 'mifflin' | 'katch';
  /** Legacy activity preset (mapped to steps if dailySteps unset) */
  activityPreset: ActivityPreset;
  /** Average daily step count (drives physiological NEAT estimate) */
  dailySteps?: number;
  /** Weekly structured training sessions (drives EAT estimate) */
  workoutsPerWeek?: number;
  /** Average session duration in minutes (default 50) */
  avgWorkoutMinutes?: number;
  /** Total MET of a usual workout (default DEFAULT_WORKOUT_MET) */
  workoutMet?: number;
  /** Optional explicit NEAT override (kcal/day) */
  customNeatKcal?: number;
  /** Optional explicit EAT override (kcal/day); leave undefined to compute from workouts */
  eatKcal: number;
  /** Whether user wants manual kcal overrides for NEAT/EAT */
  useManualTdeeKcal?: boolean;
  /** Thermic Effect of Food percentage (default 0.10 = 10%) */
  tefPercent: number;
  /** User's global fallback gram presets */
  customGramPresets?: number[];
  /** Per-food custom gram presets (foodId -> grams[]) */
  foodGramPresets?: Record<string, number[]>;
  /** First day of week in calendar strip (0 = Sun .. 6 = Sat, default 0) */
  weekStartDay?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  /** Nutrients on the line under the macros on the Log, in order (default DEFAULT_LOG_PINS) */
  pinnedLogNutrients?: TrackableNutrientKey[];
  /** Tabs pinned to the bottom navigation bar */
  pinnedNavTabs?: NavTabId[];
  /** Show text labels under bottom navigation icons (default true) */
  showNavLabels?: boolean;
  /** The Nutrients sheet also lists what no food of the day reports (default false) */
  allNutrients?: boolean;
  /** Max foods under Frequent in Add Food (default APP_CONFIG.defaults.frequentLimit) */
  frequentLimit?: number;
  /** Show exact HH:MM timestamps on logged food items (default false) */
  showExactLogTime?: boolean;
  /** List all 24 hours on the Log, including empty ones (default false) */
  showAllLogHours?: boolean;
  /** Show kcal / P / C / F totals on each Log hour that has food (default true) */
  showHourTotals?: boolean;
  /** A copy of all data in Downloads/Joule every day, Android only (default true) */
  autoBackup?: boolean;
  /** Enable swipe-to-reveal Copy / Delete on Log rows (default true) */
  logRowSwipeActions?: boolean;
  breakdownPrefs?: BreakdownPrefs;
  /** Preferred body weight display & input unit (default 'kg') */
  weightUnit?: BodyWeightUnitId;
  /** Global measurement system (default 'metric') */
  unitSystem?: UnitSystem;
  /** Order of the foods in Add food and on the Recipes page, see `foodOrderOf` */
  foodOrder?: FoodOrder;
  /** Before `foodOrder`: off meant that the hour and day do not count */
  timeOfDayPrediction?: boolean;
  /** Configurable center + button gestures */
  plusActions?: {
    tap: PlusButtonAction;
    swipeUp: PlusButtonAction;
    longPress: PlusButtonAction;
  };
}

/** The table of foods in a nutrient popup. Only `combine` is on by default. */
export interface BreakdownPrefs {
  /** One row for a food that was logged many times */
  combine?: boolean;
  /** Percent column */
  share?: boolean;
  bars?: boolean;
  portion?: boolean;
  time?: boolean;
  rank?: boolean;
}

export type PlusButtonAction = 'log_food' | 'weigh_in' | 'quick_add' | 'barcode' | 'none';

export const DEFAULT_PLUS_ACTIONS: NonNullable<UserProfile['plusActions']> = {
  tap: 'log_food',
  swipeUp: 'barcode',
  longPress: 'weigh_in',
};

export interface WeightEntry {
  id: string;
  date: string;       // YYYY-MM-DD (local)
  weightKg: number;
  bodyFatPercent?: number;
  note?: string;
  /** Optional compressed JPEG data URL for progress photo */
  photoDataUrl?: string;
  createdAt: string;
}

export interface TrendWeightPoint {
  date: string;
  scaleKg: number;
  trendKg: number;
  deltaFromTrend: number;
}

export interface FormulaTdeeBreakdown {
  formulaUsed: 'mifflin' | 'katch';
  bmr: number;
  neat: number;
  eat: number;
  tef: number;
  total: number;
  leanBodyMassKg?: number;
}

/** What the food log and the weigh-ins say; the numbers are null while there is too little of them */
export interface AdaptiveTdeeResult {
  /** Standard error of the expenditure: two of three times it is not further off */
  errorKcal: number | null;
  /** Full food days since the first weigh-in */
  foodDays: number;
  /** Average of the last full food days, up to 28 */
  avgIntakeKcal: number | null;
  note: string;
}

export interface SmartTdeeResult {
  /** Best current TDEE: the formula, moved by the food log and the weigh-ins */
  tdee: number;
  /** Pure formula estimate from profile, steps, and workouts */
  formula: FormulaTdeeBreakdown;
  /** How much of it is measured (0..1) */
  observedWeight: number;
  /** Reverse-decomposed components summing to `tdee` */
  breakdown: FormulaTdeeBreakdown;
  adaptive: AdaptiveTdeeResult;
}
