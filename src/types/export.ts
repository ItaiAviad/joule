import type { DailyTargets, FoodItem, FoodLogEntry, Recipe } from './nutrition';
import type { UserProfile, WeightEntry } from './biometric';
import type { WidgetLayoutItem } from './dashboard';

export interface JouleExportPayload {
  app: string;
  schemaVersion: number;
  exportedAt: string;
  profile: UserProfile;
  targets: DailyTargets;
  dashboardLayout: WidgetLayoutItem[];
  foodLogs: FoodLogEntry[];
  weightEntries: WeightEntry[];
  customFoods: FoodItem[];
  recipes: Recipe[];
  cachedFoods: FoodItem[];
}
