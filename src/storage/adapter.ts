import { APP_CONFIG } from '@/config/app';
import type { DailyTargets, FoodItem, FoodLogEntry, LastPortion, PastTargets, Recipe } from '@/types/nutrition';
import type { UserProfile, WeightEntry } from '@/types/biometric';
import type { WidgetLayoutItem } from '@/types/dashboard';
import type { JouleExportPayload } from '@/types/export';

export const DEFAULT_PROFILE: UserProfile = {
  bmrFormula: 'auto',
  activityPreset: 'moderate',
  eatKcal: 250,
  tefPercent: APP_CONFIG.defaults.tefPercent,
  onboardingDismissed: false,
};

export const DEFAULT_TARGETS: DailyTargets = {
  ...APP_CONFIG.defaults.targets,
};

export interface AppSnapshot {
  profile: UserProfile;
  targets: DailyTargets;
  /** Targets of earlier days, oldest first */
  pastTargets: readonly PastTargets[];
  dashboardLayout: WidgetLayoutItem[];
  foodLogs: FoodLogEntry[];
  weightEntries: WeightEntry[];
  customFoods: FoodItem[];
  recipes: Recipe[];
  cachedFoods: FoodItem[];
  /** Last logged portion (amount + unit) per food id */
  lastPortions: Record<string, LastPortion>;
}

/**
 * Clean storage boundary.
 * v1 uses IndexedDBStorageAdapter. Future cloud sync / auth adapters
 * implement this exact interface without touching UI or domain code.
 */
export interface StorageAdapter {
  loadAll(): Promise<AppSnapshot>;
  saveProfile(profile: UserProfile): Promise<void>;
  saveTargets(targets: DailyTargets, past: readonly PastTargets[]): Promise<void>;
  saveDashboardLayout(layout: WidgetLayoutItem[]): Promise<void>;

  putFoodLog(entry: FoodLogEntry): Promise<void>;
  deleteFoodLog(id: string): Promise<void>;

  putWeightEntry(entry: WeightEntry): Promise<void>;
  deleteWeightEntry(id: string): Promise<void>;

  putCustomFood(food: FoodItem): Promise<void>;
  deleteCustomFood(id: string): Promise<void>;

  putRecipe(recipe: Recipe): Promise<void>;
  deleteRecipe(id: string): Promise<void>;

  putCachedFood(food: FoodItem): Promise<void>;
  putCachedFoods(foods: FoodItem[]): Promise<void>;
  deleteCachedFoods(ids: string[]): Promise<void>;

  saveLastPortions(portions: Record<string, LastPortion>): Promise<void>;

  exportData(): Promise<JouleExportPayload>;
  importData(payload: JouleExportPayload): Promise<void>;
  clearAll(): Promise<void>;
}
