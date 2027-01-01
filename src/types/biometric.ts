import type { NutritionBarKey, TrackableNutrientKey } from '@/core/nutrientsCatalog';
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
  /** Optional extra nutrients pinned to the Log summary ribbon (empty by default) */
  pinnedLogNutrients?: ('fiber' | 'sugar' | 'sodium' | 'caffeine' | 'saturatedFat')[];
  /** Nutrients shown inside the Home Nutrients widget */
  pinnedHomeNutrients?: TrackableNutrientKey[];
  /** Up to 4 bars shown inside the Home Nutrition card (default protein/carbs/fat/fiber) */
  nutritionCardNutrients?: NutritionBarKey[];
  /** Buttons shown inside the Home Quick Actions row */
  pinnedQuickActions?: ('barcode' | 'search' | 'quick_add' | 'custom_food' | 'weigh_in')[];
  /** Vertical height preset for Home Quick Actions buttons (default 'medium') */
  quickActionsSize?: 'compact' | 'medium' | 'tall';
  /** Row layout for Home Quick Actions (default 'row') */
  quickActionsLayout?: 'row' | 'grid';
  /** Max items shown in Home Today's Log widget (0 = all, default 3) */
  todaysLogLimit?: number;
  /** Show subtle P/C/F macros under items in Home Today's Log widget (default false) */
  todaysLogShowMacros?: boolean;
  /** Tabs pinned to the bottom navigation bar */
  pinnedNavTabs?: ('dashboard' | 'log' | 'nutrients' | 'body' | 'recipes' | 'settings')[];
  /** Show text labels under bottom navigation icons (default true) */
  showNavLabels?: boolean;
  /** Hide nutrients with no amount on the Nutrition page (default true) */
  hideZeroNutrients?: boolean;
  /** Open groups on the Nutrition page (default: the first two) */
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
  /** Display options for the nutrient contributor (Food / Amount / Share) table */
  breakdownTablePrefs?: BreakdownTablePrefs;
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

export interface BreakdownTablePrefs {
  /** Show 1, 2, 3... ranking numbers (default false) */
  showRank?: boolean;
  /** Show each food's share as a bar under its row (default true) */
  showBars?: boolean;
  /** Show the hour under each food name (default false) */
  showTime?: boolean;
  /** Show the serving under each food name (default true) */
  showPortion?: boolean;
  /** Merge repeated foods into one row when ranking (default true) */
  groupRepeats?: boolean;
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
  windowDays: number;
  loggedCalorieDays: number;
  avgIntakeKcal: number | null;
  trendChangeKg: number | null;
  weeklyRateKg: number | null;
  confidence: 'low' | 'medium' | 'high';
  note: string;
}

export interface SmartTdeeResult {
  /** Best current TDEE (blended observed + formula prior) */
  tdee: number;
  /** Pure formula estimate from profile, steps, and workouts */
  formulaTdee: number;
  /** Pure observed TDEE from intake + weight trend (null if insufficient data) */
  observedTdee: number | null;
  /** Weight given to observed data (0..1) */
  observedWeight: number;
  mode: 'estimated' | 'blended' | 'observed';
  /** Reverse-decomposed components summing to `tdee` */
  breakdown: FormulaTdeeBreakdown;
  adaptive: AdaptiveTdeeResult;
}
