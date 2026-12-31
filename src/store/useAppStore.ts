import { create } from 'zustand';
import { DEFAULT_PROFILE, DEFAULT_TARGETS, type StorageAdapter } from '@/storage/adapter';
import { DEFAULT_DASHBOARD_LAYOUT, type WidgetLayoutItem } from '@/types/dashboard';
import { toDateKey } from '@/core/dates';
import { barcodeKey, cleanBarcode } from '@/core/barcode';
import { foodKey, selectCacheEvictions } from '@/core/foodDb';
import { APP_CONFIG } from '@/config/app';
import type { DailyTargets, FoodItem, FoodLogEntry, LastPortion, Recipe } from '@/types/nutrition';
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
  /** Last logged portion (amount + unit) per food id */
  lastPortions: Record<string, LastPortion>;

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
  /** Merge foods from a foods database file into the local cache; returns how many were added */
  importFoods: (foods: FoodItem[]) => Promise<number>;
  rememberPortion: (foodId: string, portion: LastPortion) => Promise<void>;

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
  lastPortions: {},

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
    const clean: FoodItem = { ...food, barcode: cleanBarcode(food.barcode) || undefined };
    const bc = barcodeKey(clean.barcode);
    const prev = get();
    // A barcode identifies exactly one food: the saved record takes it over from
    // any other custom food, and replaces cached copies with the same id/barcode.
    const rebound = bc
      ? prev.customFoods
          .filter((f) => f.id !== clean.id && barcodeKey(f.barcode) === bc)
          .map((f) => ({ ...f, barcode: undefined }))
      : [];
    const reboundIds = new Set(rebound.map((f) => f.id));
    const shadowed = prev.cachedFoods.filter(
      (f) => f.id === clean.id || (bc !== '' && barcodeKey(f.barcode) === bc)
    );
    const shadowedIds = new Set(shadowed.map((f) => f.id));
    set({
      customFoods: [
        clean,
        ...prev.customFoods
          .filter((f) => f.id !== clean.id)
          .map((f) => (reboundIds.has(f.id) ? { ...f, barcode: undefined } : f)),
      ],
      cachedFoods: prev.cachedFoods.filter((f) => !shadowedIds.has(f.id)),
    });
    const adapter = await getStorageAdapter();
    await adapter.putCustomFood(clean);
    await Promise.all(rebound.map((f) => adapter.putCustomFood(f)));
    await adapter.deleteCachedFoods([...shadowedIds]);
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
    // Custom foods and recipes have their own tables; untouched bundled seed
    // foods are always available, so caching a copy would only go stale.
    if (food.isCustom || food.isRecipe || food.source === 'recipe' || food.incomplete) return;
    if (food.id.startsWith('seed:') && !food.userEdited) return;
    const prev = get();
    const key = foodKey(food);
    // The user's own record for this id/barcode always wins over a remote copy
    if (prev.customFoods.some((f) => f.id === food.id || foodKey(f) === key)) return;

    const existing = prev.cachedFoods.find((f) => f.id === food.id || foodKey(f) === key);
    if (existing?.userEdited && !food.userEdited) return;
    const record: FoodItem = {
      ...food,
      barcode: cleanBarcode(food.barcode) || undefined,
      origin: food.origin ?? existing?.origin,
    };
    const replacedIds = prev.cachedFoods
      .filter((f) => f.id !== record.id && foodKey(f) === key)
      .map((f) => f.id);
    const next = [record, ...prev.cachedFoods.filter((f) => f.id !== record.id && foodKey(f) !== key)];

    const loggedIds = new Set(prev.foodLogs.map((l) => l.foodId));
    const evicted = selectCacheEvictions(next, APP_CONFIG.defaults.cachedFoodsCap, (f) =>
      loggedIds.has(f.id)
    );
    const evictedIds = new Set(evicted.map((f) => f.id));
    set({ cachedFoods: evictedIds.size ? next.filter((f) => !evictedIds.has(f.id)) : next });

    const adapter = await getStorageAdapter();
    await adapter.putCachedFood(record);
    await adapter.deleteCachedFoods([...replacedIds, ...evictedIds]);
  },

  async importFoods(foods) {
    const prev = get();
    const taken = new Set<string>();
    for (const f of prev.customFoods) {
      taken.add(`id:${f.id}`);
      taken.add(foodKey(f));
    }
    for (const f of prev.cachedFoods) {
      if (!f.userEdited) continue;
      taken.add(`id:${f.id}`);
      taken.add(foodKey(f));
    }
    const incoming: FoodItem[] = [];
    for (const f of foods) {
      if (taken.has(`id:${f.id}`) || taken.has(foodKey(f))) continue;
      taken.add(`id:${f.id}`);
      taken.add(foodKey(f));
      incoming.push({ ...f, isCustom: undefined, origin: f.origin ?? 'import' });
    }
    if (incoming.length === 0) return 0;
    const incomingIds = new Set(incoming.map((f) => f.id));
    const incomingKeys = new Set(incoming.map(foodKey));
    const replaced = prev.cachedFoods.filter(
      (f) => incomingIds.has(f.id) || incomingKeys.has(foodKey(f))
    );
    const replacedIds = new Set(replaced.map((f) => f.id));
    set({
      cachedFoods: [...incoming, ...prev.cachedFoods.filter((f) => !replacedIds.has(f.id))],
    });
    const adapter = await getStorageAdapter();
    await adapter.deleteCachedFoods([...replacedIds].filter((id) => !incomingIds.has(id)));
    await adapter.putCachedFoods(incoming);
    return incoming.length;
  },

  async rememberPortion(foodId, portion) {
    const next = { ...get().lastPortions, [foodId]: portion };
    set({ lastPortions: next });
    await (await getStorageAdapter()).saveLastPortions(next);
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
      lastPortions: {},
    });
    writeBootCache(get());
  },
}));
