import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import { DEFAULT_PROFILE, DEFAULT_TARGETS, type StorageAdapter } from '@/storage/adapter';
import { toDateKey } from '@/core/dates';
import { barcodeKey, cleanBarcode } from '@/core/barcode';
import { foodKey, selectCacheEvictions } from '@/core/foodDb';
import { archiveTargets, setTargetsOn, targetsOn } from '@/core/targets';
import { APP_CONFIG } from '@/config/app';
import { showToast } from './useToast';
import type { DailyTargets, FoodItem, FoodLogEntry, LastPortion, PastTargets, Recipe } from '@/types/nutrition';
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
  /** The targets from today on. Pages that show a day use `useDayTargets`. */
  targets: DailyTargets;
  pastTargets: readonly PastTargets[];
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
  /** From today on; for a `date` before today, only that day */
  updateTargets: (targets: DailyTargets, date?: string) => Promise<void>;

  /** Add entries, or replace those with the same id. UI code uses `logActions`, which offers Undo. */
  putFoodLogs: (entries: FoodLogEntry[]) => Promise<void>;
  deleteFoodLogs: (ids: string[]) => Promise<void>;

  upsertWeightEntry: (entry: WeightEntry) => Promise<void>;
  deleteWeightEntry: (id: string) => Promise<void>;

  upsertCustomFood: (food: FoodItem) => Promise<void>;
  deleteCustomFood: (id: string) => Promise<void>;

  upsertRecipe: (recipe: Recipe) => Promise<void>;
  deleteRecipe: (id: string) => Promise<void>;

  cacheFood: (food: FoodItem) => Promise<void>;
  /** Put foods in the place of the ones they come from; one that changed in the meantime stays */
  replaceCachedFoods: (changes: ReadonlyMap<FoodItem, FoodItem>) => Promise<void>;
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
  pastTargets: readonly PastTargets[];
  foodLogs: FoodLogEntry[];
  weightEntries: WeightEntry[];
}

function readBootCache(): BootCacheSnapshot | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(BOOT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BootCacheSnapshot>;
    if (!parsed?.profile || !parsed.targets) return null;
    return {
      profile: parsed.profile,
      targets: parsed.targets,
      pastTargets: parsed.pastTargets ?? [],
      foodLogs: Array.isArray(parsed.foodLogs) ? parsed.foodLogs : [],
      weightEntries: Array.isArray(parsed.weightEntries) ? parsed.weightEntries : [],
    };
  } catch {
    return null;
  }
}

let bootCacheTimer = 0;

/** Saves the start-up copy a moment later, so its JSON work never lands inside an animation. */
function writeBootCache(): void {
  if (typeof window === 'undefined') return;
  window.clearTimeout(bootCacheTimer);
  bootCacheTimer = window.setTimeout(flushBootCache, 600);
}

function flushBootCache(): void {
  bootCacheTimer = 0;
  const state = useAppStore.getState();
  try {
    // Keep cache compact for instant JSON.parse on cold start (last 14 days of logs, newest 30 weigh-ins)
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 14);
    const cutoffKey = toDateKey(cutoff);
    const payload: BootCacheSnapshot = {
      profile: state.profile,
      targets: state.targets,
      pastTargets: state.pastTargets,
      foodLogs: state.foodLogs.filter((l) => l.date >= cutoffKey),
      // The database gives them oldest first
      weightEntries: [...state.weightEntries].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30),
    };
    localStorage.setItem(BOOT_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private mode errors
  }
}

let lastSeenDay = toDateKey();

/** The app stays open for days: on a new day it shows that day, or food would go to the day before. */
export function followToday(): void {
  const today = toDateKey();
  if (today === lastSeenDay) return;
  lastSeenDay = today;
  useAppStore.setState({ selectedDate: today });
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return followToday();
    // The app can be killed in the background: save now if a write is waiting
    if (bootCacheTimer) {
      window.clearTimeout(bootCacheTimer);
      flushBootCache();
    }
  });
}

const initialBootCache = readBootCache();

let hydratePromise: Promise<void> | null = null;

/**
 * Every change to the data goes through here. Before the saved data is loaded it waits, because that
 * data would replace it. When the database refuses it, the user hears about it.
 */
const change =
  <A extends unknown[]>(run: (...args: A) => Promise<void>) =>
  async (...args: A): Promise<void> => {
    try {
      const { hydrated, hydrate } = useAppStore.getState();
      if (!hydrated) await hydrate();
      await run(...args);
    } catch (err) {
      console.error(err);
      showToast('Not saved');
    }
  };

export const useAppStore = create<AppState>((set, get) => ({
  hydrated: false,
  bootCached: Boolean(initialBootCache),
  selectedDate: toDateKey(),

  profile: initialBootCache?.profile ?? DEFAULT_PROFILE,
  targets: initialBootCache?.targets ?? DEFAULT_TARGETS,
  pastTargets: initialBootCache?.pastTargets ?? [],
  foodLogs: initialBootCache?.foodLogs ?? [],
  weightEntries: initialBootCache?.weightEntries ?? [],
  customFoods: [],
  recipes: [],
  cachedFoods: [],
  lastPortions: {},

  async hydrate() {
    if (get().hydrated) return;
    if (!hydratePromise) {
      const load = () => getStorageAdapter().then((adapter) => adapter.loadAll());
      hydratePromise = load()
        // Right after a restart the database can still be locked for a moment
        .catch(() => new Promise((r) => setTimeout(r, 400)).then(load))
        .then((snap) => {
          set({ ...snap, hydrated: true, bootCached: true });
          writeBootCache();
        })
        .catch((err: unknown) => {
          hydratePromise = null; // the next change tries again
          throw err;
        });
    }
    await hydratePromise;
  },

  setSelectedDate(date) {
    set({ selectedDate: date });
  },

  updateProfile: change(async (patch) => {
    const next = { ...get().profile, ...patch };
    set({ profile: next });
    writeBootCache();
    await (await getStorageAdapter()).saveProfile(next);
  }),

  updateTargets: change(async (targets, date = toDateKey()) => {
    const { targets: current, pastTargets: past } = get();
    const today = toDateKey();
    const next =
      date < today
        ? { targets: current, pastTargets: setTargetsOn(date, targets, current, past) }
        : { targets, pastTargets: archiveTargets(today, current, past) };
    set(next);
    writeBootCache();
    await (await getStorageAdapter()).saveTargets(next.targets, next.pastTargets);
  }),

  putFoodLogs: change(async (entries) => {
    const ids = new Set(entries.map((e) => e.id));
    set((s) => ({ foodLogs: [...entries, ...s.foodLogs.filter((l) => !ids.has(l.id))] }));
    writeBootCache();
    const adapter = await getStorageAdapter();
    await Promise.all(entries.map((e) => adapter.putFoodLog(e)));
  }),

  deleteFoodLogs: change(async (ids) => {
    const gone = new Set(ids);
    set((s) => ({ foodLogs: s.foodLogs.filter((l) => !gone.has(l.id)) }));
    writeBootCache();
    const adapter = await getStorageAdapter();
    await Promise.all(ids.map((id) => adapter.deleteFoodLog(id)));
  }),

  upsertWeightEntry: change(async (entry) => {
    set((s) => ({
      weightEntries: [
        entry,
        ...s.weightEntries.filter((w) => w.id !== entry.id && w.date !== entry.date),
      ],
    }));
    writeBootCache();
    await (await getStorageAdapter()).putWeightEntry(entry);
  }),

  deleteWeightEntry: change(async (id) => {
    set((s) => ({ weightEntries: s.weightEntries.filter((w) => w.id !== id) }));
    writeBootCache();
    await (await getStorageAdapter()).deleteWeightEntry(id);
  }),

  upsertCustomFood: change(async (food) => {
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
  }),

  deleteCustomFood: change(async (id) => {
    set((s) => ({ customFoods: s.customFoods.filter((f) => f.id !== id) }));
    await (await getStorageAdapter()).deleteCustomFood(id);
  }),

  upsertRecipe: change(async (recipe) => {
    set((s) => ({
      recipes: [recipe, ...s.recipes.filter((r) => r.id !== recipe.id)],
    }));
    await (await getStorageAdapter()).putRecipe(recipe);
  }),

  deleteRecipe: change(async (id) => {
    set((s) => ({ recipes: s.recipes.filter((r) => r.id !== id) }));
    await (await getStorageAdapter()).deleteRecipe(id);
  }),

  cacheFood: change(async (food) => {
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
  }),

  async replaceCachedFoods(changes) {
    const { cachedFoods } = get();
    const changed = cachedFoods.flatMap((f) => changes.get(f) ?? []);
    if (changed.length === 0) return;
    set({ cachedFoods: cachedFoods.map((f) => changes.get(f) ?? f) });
    await (await getStorageAdapter()).putCachedFoods(changed);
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

  rememberPortion: change(async (foodId, portion) => {
    const next = { ...get().lastPortions, [foodId]: portion };
    set({ lastPortions: next });
    await (await getStorageAdapter()).saveLastPortions(next);
  }),

  async exportBackup() {
    return (await getStorageAdapter()).exportData();
  },

  async importBackup(payload) {
    const adapter = await getStorageAdapter();
    await adapter.importData(payload);
    const snap = await adapter.loadAll();
    set({ ...snap, hydrated: true, bootCached: true });
    writeBootCache();
  },

  async resetAllData() {
    await (await getStorageAdapter()).clearAll();
    set({
      profile: DEFAULT_PROFILE,
      targets: DEFAULT_TARGETS,
      pastTargets: [],
      foodLogs: [],
      weightEntries: [],
      customFoods: [],
      recipes: [],
      cachedFoods: [],
      lastPortions: {},
    });
    writeBootCache();
  },
}));

/** Read only these fields, so a component re-renders only when one of them changes. */
export function useStorePick<K extends keyof AppState>(...keys: K[]): Pick<AppState, K> {
  return useAppStore(
    useShallow((s) => Object.fromEntries(keys.map((k) => [k, s[k]])) as Pick<AppState, K>)
  );
}

/** Targets of the selected day: a later change does not touch the days before it. */
export const useDayTargets = (): DailyTargets =>
  useAppStore((s) => targetsOn(s.selectedDate, s.targets, s.pastTargets));
