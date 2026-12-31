import { create } from 'zustand';
import { DEFAULT_PROFILE, DEFAULT_TARGETS, type StorageAdapter } from '@/storage/adapter';
import { DEFAULT_DASHBOARD_LAYOUT, type WidgetLayoutItem } from '@/types/dashboard';
import { toDateKey } from '@/core/dates';
import type { DailyTargets, FoodItem, FoodLogEntry, Recipe } from '@/types/nutrition';
import type { UserProfile, WeightEntry } from '@/types/biometric';
import type { JouleExportPayload } from '@/types/export';

let storageAdapterPromise: Promise<StorageAdapter> | null = null;
function getStorageAdapter(): Promise<StorageAdapter> {
  if (!storageAdapterPromise) {
    storageAdapterPromise = import('@/storage/indexeddb').then((m) => m.storageAdapter);
  }
  return storageAdapterPromise;
}

interface AppState {
  hydrated: boolean;
  bootCached: boolean;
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

const BOOT_CACHE_KEY = 'joule_boot_cache_v1';

interface BootCacheSnapshot {
  profile: UserProfile;
  targets: DailyTargets;
  dashboardLayout: WidgetLayoutItem[];
  foodLogs: FoodLogEntry[];
  weightEntries: WeightEntry[];
}

function readBootCache(): BootCacheSnapshot | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(BOOT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BootCacheSnapshot>;
    if (!parsed || !parsed.profile || !parsed.targets || !Array.isArray(parsed.dashboardLayout)) {
      return null;
    }
    return {
      profile: parsed.profile,
      targets: parsed.targets,
      dashboardLayout: parsed.dashboardLayout,
      foodLogs: Array.isArray(parsed.foodLogs) ? parsed.foodLogs : [],
      weightEntries: Array.isArray(parsed.weightEntries) ? parsed.weightEntries : [],
    };
  } catch {
    return null;
  }
}

function writeBootCache(state: Pick<AppState, 'profile' | 'targets' | 'dashboardLayout' | 'foodLogs' | 'weightEntries'>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    // Keep cache compact for instant JSON.parse on cold start (last 14 days of logs + 30 weigh-ins)
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 14);
    const cutoffKey = toDateKey(cutoff);
    const recentLogs = state.foodLogs.filter((l) => l.date >= cutoffKey).slice(0, 300);
    const recentWeights = state.weightEntries.slice(0, 30);
    const payload: BootCacheSnapshot = {
      profile: state.profile,
      targets: state.targets,
      dashboardLayout: state.dashboardLayout,
      foodLogs: recentLogs,
      weightEntries: recentWeights,
    };
    localStorage.setItem(BOOT_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private mode errors
  }
}

const initialBootCache = readBootCache();

let hydratePromise: Promise<void> | null = null;

export const useAppStore = create<AppState>((set, get) => ({
  hydrated: false,
  bootCached: Boolean(initialBootCache),
  selectedDate: toDateKey(),

  profile: initialBootCache?.profile ?? DEFAULT_PROFILE,
  targets: initialBootCache?.targets ?? DEFAULT_TARGETS,
  dashboardLayout: initialBootCache?.dashboardLayout ?? DEFAULT_DASHBOARD_LAYOUT,
  foodLogs: initialBootCache?.foodLogs ?? [],
  weightEntries: initialBootCache?.weightEntries ?? [],
  customFoods: [],
  recipes: [],
  cachedFoods: [],

  async hydrate() {
    if (get().hydrated) return;
    if (!hydratePromise) {
      hydratePromise = getStorageAdapter()
        .then((adapter) => adapter.loadAll())
        .then((snap) => {
          set({ ...snap, hydrated: true, bootCached: true });
          writeBootCache(snap);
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
    writeBootCache(get());
    await (await getStorageAdapter()).saveProfile(next);
  },

  async updateTargets(targets) {
    set({ targets });
    writeBootCache(get());
    await (await getStorageAdapter()).saveTargets(targets);
  },

  async updateDashboardLayout(dashboardLayout) {
    set({ dashboardLayout });
    writeBootCache(get());
    await (await getStorageAdapter()).saveDashboardLayout(dashboardLayout);
  },

  async addFoodLog(entry) {
    set((s) => ({
      foodLogs: [entry, ...s.foodLogs.filter((l) => l.id !== entry.id)],
    }));
    writeBootCache(get());
    await (await getStorageAdapter()).putFoodLog(entry);
  },

  async deleteFoodLog(id) {
    set((s) => ({ foodLogs: s.foodLogs.filter((l) => l.id !== id) }));
    writeBootCache(get());
    await (await getStorageAdapter()).deleteFoodLog(id);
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
    writeBootCache(get());
    const adapter = await getStorageAdapter();
    await Promise.all(clones.map((c) => adapter.putFoodLog(c)));
  },

  async upsertWeightEntry(entry) {
    set((s) => ({
      weightEntries: [
        entry,
        ...s.weightEntries.filter((w) => w.id !== entry.id && w.date !== entry.date),
      ],
    }));
    writeBootCache(get());
    await (await getStorageAdapter()).putWeightEntry(entry);
  },

  async deleteWeightEntry(id) {
    set((s) => ({ weightEntries: s.weightEntries.filter((w) => w.id !== id) }));
    writeBootCache(get());
    await (await getStorageAdapter()).deleteWeightEntry(id);
  },

  async upsertCustomFood(food) {
    set((s) => ({
      customFoods: [food, ...s.customFoods.filter((f) => f.id !== food.id)],
    }));
    await (await getStorageAdapter()).putCustomFood(food);
  },

  async deleteCustomFood(id) {
    set((s) => ({ customFoods: s.customFoods.filter((f) => f.id !== id) }));
    await (await getStorageAdapter()).deleteCustomFood(id);
  },

  async upsertRecipe(recipe) {
    set((s) => ({
      recipes: [recipe, ...s.recipes.filter((r) => r.id !== recipe.id)],
    }));
    await (await getStorageAdapter()).putRecipe(recipe);
  },

  async deleteRecipe(id) {
    set((s) => ({ recipes: s.recipes.filter((r) => r.id !== id) }));
    await (await getStorageAdapter()).deleteRecipe(id);
  },

  async cacheFood(food) {
    if (food.isCustom || food.isRecipe) return;
    set((s) => ({
      cachedFoods: [food, ...s.cachedFoods.filter((f) => f.id !== food.id)].slice(0, 200),
    }));
    await (await getStorageAdapter()).putCachedFood(food);
  },

  async exportBackup() {
    return (await getStorageAdapter()).exportData();
  },

  async importBackup(payload) {
    const adapter = await getStorageAdapter();
    await adapter.importData(payload);
    const snap = await adapter.loadAll();
    set({ ...snap, hydrated: true, bootCached: true });
    writeBootCache(snap);
  },

  async resetAllData() {
    await (await getStorageAdapter()).clearAll();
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
    writeBootCache(get());
  },
}));
