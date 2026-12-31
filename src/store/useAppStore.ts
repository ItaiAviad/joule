import { create } from 'zustand';
import { storageAdapter, DEFAULT_PROFILE, DEFAULT_TARGETS } from '@/storage/indexeddb';
import { DEFAULT_DASHBOARD_LAYOUT, type WidgetLayoutItem } from '@/types/dashboard';
import { toDateKey } from '@/core/dates';
import type { DailyTargets, FoodItem, FoodLogEntry, Recipe } from '@/types/nutrition';
import type { UserProfile, WeightEntry } from '@/types/biometric';
import type { JouleExportPayload } from '@/types/export';

interface AppState {
  hydrated: boolean;
  selectedDate: string;

  profile: UserProfile;
  targets: DailyTargets;
  dashboardLayout: WidgetLayoutItem[];
  foodLogs: FoodLogEntry[];
  weightEntries: WeightEntry[];
  customFoods: FoodItem[];
  recipes: Recipe[];
  cachedFoods: FoodItem[];

  hydrate: () => Promise<void>;
  setSelectedDate: (date: string) => void;

  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  updateTargets: (targets: DailyTargets) => Promise<void>;
  updateDashboardLayout: (layout: WidgetLayoutItem[]) => Promise<void>;

  addFoodLog: (entry: FoodLogEntry) => Promise<void>;
  deleteFoodLog: (id: string) => Promise<void>;
  copyFoodLogsToDate: (entries: FoodLogEntry[], targetDate: string, targetHour?: number) => Promise<void>;

  upsertWeightEntry: (entry: WeightEntry) => Promise<void>;
  deleteWeightEntry: (id: string) => Promise<void>;

  upsertCustomFood: (food: FoodItem) => Promise<void>;
  deleteCustomFood: (id: string) => Promise<void>;

  upsertRecipe: (recipe: Recipe) => Promise<void>;
  deleteRecipe: (id: string) => Promise<void>;

  cacheFood: (food: FoodItem) => Promise<void>;

  exportBackup: () => Promise<JouleExportPayload>;
  importBackup: (payload: JouleExportPayload) => Promise<void>;
  resetAllData: () => Promise<void>;
}

let hydratePromise: Promise<void> | null = null;

export const useAppStore = create<AppState>((set, get) => ({
  hydrated: false,
  selectedDate: toDateKey(),

  profile: DEFAULT_PROFILE,
  targets: DEFAULT_TARGETS,
  dashboardLayout: DEFAULT_DASHBOARD_LAYOUT,
  foodLogs: [],
  weightEntries: [],
  customFoods: [],
  recipes: [],
  cachedFoods: [],

  async hydrate() {
    if (get().hydrated) return;
    if (!hydratePromise) {
      hydratePromise = storageAdapter.loadAll().then((snap) => {
        set({ ...snap, hydrated: true });
      });
    }
    await hydratePromise;
  },

  setSelectedDate(date) {
    set({ selectedDate: date });
  },

  async updateProfile(patch) {
    const next = { ...get().profile, ...patch };
    set({ profile: next });
    await storageAdapter.saveProfile(next);
  },

  async updateTargets(targets) {
    set({ targets });
    await storageAdapter.saveTargets(targets);
  },

  async updateDashboardLayout(dashboardLayout) {
    set({ dashboardLayout });
    await storageAdapter.saveDashboardLayout(dashboardLayout);
  },

  async addFoodLog(entry) {
    set((s) => ({
      foodLogs: [entry, ...s.foodLogs.filter((l) => l.id !== entry.id)],
    }));
    await storageAdapter.putFoodLog(entry);
  },

  async deleteFoodLog(id) {
    set((s) => ({ foodLogs: s.foodLogs.filter((l) => l.id !== id) }));
    await storageAdapter.deleteFoodLog(id);
  },

  async copyFoodLogsToDate(entries, targetDate, targetHour) {
    const nowIso = new Date().toISOString();
    const clones: FoodLogEntry[] = entries.map((e, idx) => ({
      ...e,
      id: `log_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
      date: targetDate,
      hour: targetHour ?? e.hour,
      createdAt: nowIso,
    }));
    set((s) => ({ foodLogs: [...clones, ...s.foodLogs] }));
    await Promise.all(clones.map((c) => storageAdapter.putFoodLog(c)));
  },

  async upsertWeightEntry(entry) {
    set((s) => ({
      weightEntries: [
        entry,
        ...s.weightEntries.filter((w) => w.id !== entry.id && w.date !== entry.date),
      ],
    }));
    await storageAdapter.putWeightEntry(entry);
  },

  async deleteWeightEntry(id) {
    set((s) => ({ weightEntries: s.weightEntries.filter((w) => w.id !== id) }));
    await storageAdapter.deleteWeightEntry(id);
  },

  async upsertCustomFood(food) {
    set((s) => ({
      customFoods: [food, ...s.customFoods.filter((f) => f.id !== food.id)],
    }));
    await storageAdapter.putCustomFood(food);
  },

  async deleteCustomFood(id) {
    set((s) => ({ customFoods: s.customFoods.filter((f) => f.id !== id) }));
    await storageAdapter.deleteCustomFood(id);
  },

  async upsertRecipe(recipe) {
    set((s) => ({
      recipes: [recipe, ...s.recipes.filter((r) => r.id !== recipe.id)],
    }));
    await storageAdapter.putRecipe(recipe);
  },

  async deleteRecipe(id) {
    set((s) => ({ recipes: s.recipes.filter((r) => r.id !== id) }));
    await storageAdapter.deleteRecipe(id);
  },

  async cacheFood(food) {
    if (food.isCustom || food.isRecipe) return;
    set((s) => ({
      cachedFoods: [food, ...s.cachedFoods.filter((f) => f.id !== food.id)].slice(0, 200),
    }));
    await storageAdapter.putCachedFood(food);
  },

  async exportBackup() {
    return storageAdapter.exportData();
  },

  async importBackup(payload) {
    await storageAdapter.importData(payload);
    const snap = await storageAdapter.loadAll();
    set({ ...snap, hydrated: true });
  },

  async resetAllData() {
    await storageAdapter.clearAll();
    set({
      profile: DEFAULT_PROFILE,
      targets: DEFAULT_TARGETS,
      dashboardLayout: DEFAULT_DASHBOARD_LAYOUT,
      foodLogs: [],
      weightEntries: [],
      customFoods: [],
      recipes: [],
      cachedFoods: [],
    });
  },
}));
