import Dexie, { type EntityTable } from 'dexie';
import { APP_CONFIG } from '@/config/app';
import {
  normalizeDashboardLayout,
  type WidgetLayoutItem,
} from '@/types/dashboard';
import type { DailyTargets, FoodItem, FoodLogEntry, Recipe } from '@/types/nutrition';
import type { UserProfile, WeightEntry } from '@/types/biometric';
import type { JouleExportPayload } from '@/types/export';
import type { AppSnapshot, StorageAdapter } from './adapter';

interface KvRecord {
  key: string;
  value: unknown;
}

class JouleDatabase extends Dexie {
  kv!: EntityTable<KvRecord, 'key'>;
  foodLogs!: EntityTable<FoodLogEntry, 'id'>;
  weightEntries!: EntityTable<WeightEntry, 'id'>;
  customFoods!: EntityTable<FoodItem, 'id'>;
  recipes!: EntityTable<Recipe, 'id'>;
  cachedFoods!: EntityTable<FoodItem, 'id'>;

  constructor() {
    super('joule_db');
    this.version(1).stores({
      kv: 'key',
      foodLogs: 'id, date, foodId, createdAt',
      weightEntries: 'id, date, createdAt',
      customFoods: 'id, name, barcode, updatedAt',
      recipes: 'id, name, updatedAt',
      cachedFoods: 'id, name, barcode, updatedAt',
    });
  }
}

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

export class IndexedDBStorageAdapter implements StorageAdapter {
  private db = new JouleDatabase();

  async loadAll(): Promise<AppSnapshot> {
    const [
      profileRow,
      targetsRow,
      layoutRow,
      foodLogs,
      weightEntries,
      customFoods,
      recipes,
      cachedFoods,
    ] = await Promise.all([
      this.db.kv.get('profile'),
      this.db.kv.get('targets'),
      this.db.kv.get('dashboardLayout'),
      this.db.foodLogs.toArray(),
      this.db.weightEntries.toArray(),
      this.db.customFoods.toArray(),
      this.db.recipes.toArray(),
      this.db.cachedFoods.toArray(),
    ]);

    return {
      profile: (profileRow?.value as UserProfile) ?? DEFAULT_PROFILE,
      targets: (targetsRow?.value as DailyTargets) ?? DEFAULT_TARGETS,
      dashboardLayout: normalizeDashboardLayout(
        layoutRow?.value as WidgetLayoutItem[] | undefined
      ),
      foodLogs,
      weightEntries,
      customFoods,
      recipes,
      cachedFoods,
    };
  }

  async saveProfile(profile: UserProfile): Promise<void> {
    await this.db.kv.put({ key: 'profile', value: profile });
  }

  async saveTargets(targets: DailyTargets): Promise<void> {
    await this.db.kv.put({ key: 'targets', value: targets });
  }

  async saveDashboardLayout(layout: WidgetLayoutItem[]): Promise<void> {
    await this.db.kv.put({ key: 'dashboardLayout', value: layout });
  }

  async putFoodLog(entry: FoodLogEntry): Promise<void> {
    await this.db.foodLogs.put(entry);
  }

  async deleteFoodLog(id: string): Promise<void> {
    await this.db.foodLogs.delete(id);
  }

  async putWeightEntry(entry: WeightEntry): Promise<void> {
    await this.db.weightEntries.put(entry);
  }

  async deleteWeightEntry(id: string): Promise<void> {
    await this.db.weightEntries.delete(id);
  }

  async putCustomFood(food: FoodItem): Promise<void> {
    await this.db.customFoods.put(food);
  }

  async deleteCustomFood(id: string): Promise<void> {
    await this.db.customFoods.delete(id);
  }

  async putRecipe(recipe: Recipe): Promise<void> {
    await this.db.recipes.put(recipe);
  }

  async deleteRecipe(id: string): Promise<void> {
    await this.db.recipes.delete(id);
  }

  async putCachedFood(food: FoodItem): Promise<void> {
    await this.db.cachedFoods.put(food);
  }

  async exportData(): Promise<JouleExportPayload> {
    const snap = await this.loadAll();
    return {
      app: APP_CONFIG.name,
      schemaVersion: APP_CONFIG.exportSchemaVersion,
      exportedAt: new Date().toISOString(),
      ...snap,
    };
  }

  async importData(payload: JouleExportPayload): Promise<void> {
    await this.db.transaction(
      'rw',
      [
        this.db.kv,
        this.db.foodLogs,
        this.db.weightEntries,
        this.db.customFoods,
        this.db.recipes,
        this.db.cachedFoods,
      ],
      async () => {
        await this.db.kv.clear();
        await this.db.foodLogs.clear();
        await this.db.weightEntries.clear();
        await this.db.customFoods.clear();
        await this.db.recipes.clear();
        await this.db.cachedFoods.clear();

        if (payload.profile) {
          await this.db.kv.put({ key: 'profile', value: payload.profile });
        }
        if (payload.targets) {
          await this.db.kv.put({ key: 'targets', value: payload.targets });
        }
        if (payload.dashboardLayout) {
          await this.db.kv.put({ key: 'dashboardLayout', value: payload.dashboardLayout });
        }
        if (payload.foodLogs?.length) {
          await this.db.foodLogs.bulkPut(payload.foodLogs);
        }
        if (payload.weightEntries?.length) {
          await this.db.weightEntries.bulkPut(payload.weightEntries);
        }
        if (payload.customFoods?.length) {
          await this.db.customFoods.bulkPut(payload.customFoods);
        }
        if (payload.recipes?.length) {
          await this.db.recipes.bulkPut(payload.recipes);
        }
        if (payload.cachedFoods?.length) {
          await this.db.cachedFoods.bulkPut(payload.cachedFoods);
        }
      }
    );
  }

  async clearAll(): Promise<void> {
    await this.db.transaction(
      'rw',
      [
        this.db.kv,
        this.db.foodLogs,
        this.db.weightEntries,
        this.db.customFoods,
        this.db.recipes,
        this.db.cachedFoods,
      ],
      async () => {
        await Promise.all([
          this.db.kv.clear(),
          this.db.foodLogs.clear(),
          this.db.weightEntries.clear(),
          this.db.customFoods.clear(),
          this.db.recipes.clear(),
          this.db.cachedFoods.clear(),
        ]);
      }
    );
  }
}

export const storageAdapter: StorageAdapter = new IndexedDBStorageAdapter();
