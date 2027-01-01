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
  /** Whether onboarding was completed or skipped */
  onboardingDismissed: boolean;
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
  /** Hide nutrients with no amount in the Nutrients sheet (default true) */
  hideZeroNutrients?: boolean;
  /** Open groups in the Nutrients sheet (default: the first two) */
  openNutrientSections?: string[];
  /** Max foods under Frequent in Add Food (default APP_CONFIG.defaults.frequentLimit) */
  frequentLimit?: number;
  /** Show exact HH:MM timestamps on logged food items (default false) */
  showExactLogTime?: boolean;
  /** List all 24 hours on the Log, including empty ones (default false) */
  showAllLogHours?: boolean;
  /** Show kcal / P / C / F totals on each Log hour that has food (default true) */
  showHourTotals?: boolean;
  /** Enable swipe-to-reveal Copy / Delete on Log rows (default true) */
  logRowSwipeActions?: boolean;
  breakdownPrefs?: BreakdownPrefs;
  /** The nutrients of a food popup are open (default true) */
  foodNutrientsOpen?: boolean;
  /** Preferred body weight display & input unit (default 'kg') */
  weightUnit?: BodyWeightUnitId;
  /** Global measurement system (default 'metric') */
  unitSystem?: UnitSystem;
  /** Weight frequent foods by time-of-day affinity (default true) */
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

export interface AdaptiveTdeeResult {
  estimatedTdee: number | null;
  /** Standard error of the estimate */
  errorKcal: number | null;
  /** Days between the first and the last weigh-in that count */
  windowDays: number;
  loggedCalorieDays: number;
  avgIntakeKcal: number | null;
  trendChangeKg: number | null;
  confidence: 'low' | 'medium' | 'high';
  note: string;
}

export interface SmartTdeeResult {
  /** Best current TDEE (blended observed + formula prior) */
  tdee: number;
  /** Pure formula estimate from profile, steps, and workouts */
  formula: FormulaTdeeBreakdown;
  /** Pure observed TDEE from intake + weight trend (null if insufficient data) */
  observedTdee: number | null;
  /** Weight given to observed data (0..1) */
  observedWeight: number;
  mode: 'estimated' | 'blended' | 'observed';
  /** Reverse-decomposed components summing to `tdee` */
  breakdown: FormulaTdeeBreakdown;
  adaptive: AdaptiveTdeeResult;
}
