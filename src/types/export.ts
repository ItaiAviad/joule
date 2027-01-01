import type { DailyTargets, FoodItem, FoodLogEntry, LastPortion, PastTargets, Recipe } from './nutrition';
import type { UserProfile, WeightEntry } from './biometric';

export interface JouleExportPayload {
  app: string;
  schemaVersion: number;
  exportedAt: string;
  profile: UserProfile;
  targets: DailyTargets;
  /** Targets of earlier days, oldest first (missing in older backups) */
  pastTargets?: readonly PastTargets[];
  foodLogs: FoodLogEntry[];
  weightEntries: WeightEntry[];
  customFoods: FoodItem[];
  recipes: Recipe[];
  cachedFoods: FoodItem[];
  /** Last logged portion per food id (optional for backups made before it existed) */
  lastPortions?: Record<string, LastPortion>;
}
