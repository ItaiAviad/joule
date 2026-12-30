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
  age?: number;
  heightCm?: number;
  /** Optional body fat percentage (3..60); enables Katch-McArdle BMR */
  bodyFatPercent?: number;
  /** Preferred BMR equation */
  bmrFormula: 'auto' | 'mifflin' | 'katch';
  /** Activity preset for NEAT estimation */
  activityPreset: ActivityPreset;
  /** Explicit NEAT override (kcal/day) when user wants full manual control */
  customNeatKcal?: number;
  /** Average daily exercise expenditure (EAT, kcal/day) */
  eatKcal: number;
  /** Thermic Effect of Food percentage (default 0.10 = 10%) */
  tefPercent: number;
  /** Whether onboarding was completed or skipped */
  onboardingDismissed: boolean;
  /** User's global fallback gram presets */
  customGramPresets?: number[];
  /** Per-food custom gram presets (foodId -> grams[]) */
  foodGramPresets?: Record<string, number[]>;
  /** Tabs pinned to the bottom navigation bar */
  pinnedNavTabs?: ('dashboard' | 'log' | 'nutrients' | 'body' | 'recipes' | 'settings')[];
}

export interface WeightEntry {
  id: string;
  date: string;       // YYYY-MM-DD (local)
  weightKg: number;
  bodyFatPercent?: number;
  note?: string;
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
