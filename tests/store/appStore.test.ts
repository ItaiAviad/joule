import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PROFILE, DEFAULT_TARGETS, type AppSnapshot } from '@/storage/adapter';
import type { FoodLogEntry } from '@/types/nutrition';
import type { WeightEntry } from '@/types/biometric';

const log = (id: string, date = '2027-01-02') => ({ id, date, hour: 8, foodId: id, createdAt: `${date}T08:00:00Z` }) as FoodLogEntry;
const weighIn = (date: string) => ({ id: `w_${date}`, date, weightKg: 80 }) as WeightEntry;

let release: (() => void) | undefined;
let saved: AppSnapshot;
const adapter = {
  loadAll: vi.fn(async () => {
    await new Promise<void>((r) => (release = r));
    return saved;
  }),
  putFoodLog: vi.fn(async (_: FoodLogEntry) => undefined),
  saveLastPortions: vi.fn(async (_: unknown) => undefined),
};
vi.mock('@/storage/indexeddb', () => ({ storageAdapter: adapter }));

const listeners: Record<string, () => void> = {};
const page = { visibilityState: 'visible', addEventListener: (name: string, run: () => void) => (listeners[name] = run) };
const storage = new Map<string, string>();

async function start() {
  vi.resetModules();
  const { useAppStore } = await import('@/store/useAppStore');
  const { useToast } = await import('@/store/useToast');
  const loaded = useAppStore.getState().hydrate();
  await vi.waitFor(() => expect(release).toBeDefined());
  return { store: () => useAppStore.getState(), toast: () => useToast.getState().message, finish: async () => { release!(); await loaded; } };
}

beforeEach(() => {
  release = undefined;
  storage.clear();
  vi.clearAllMocks();
  saved = {
    profile: DEFAULT_PROFILE, targets: DEFAULT_TARGETS, pastTargets: [], foodLogs: [log('old')], weightEntries: [],
    customFoods: [], recipes: [], cachedFoods: [], lastPortions: { old: { amount: 2, unitKey: 'std:g' } as never },
  };
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v) });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 0, 2, 22));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('app store', () => {
  it('keeps food that is logged before the saved data is loaded', async () => {
    const app = await start();
    const logged = app.store().putFoodLogs([log('new')]);
    const remembered = app.store().rememberPortion('new', { amount: 1, unitKey: 'std:g' } as never);
    await app.finish();
    await Promise.all([logged, remembered]);
    expect(app.store().foodLogs.map((l) => l.id)).toEqual(['new', 'old']);
    expect(Object.keys(adapter.saveLastPortions.mock.calls[0]![0] as object)).toEqual(['old', 'new']);
  });

  it('says so when the phone cannot save', async () => {
    const app = await start();
    await app.finish();
    adapter.putFoodLog.mockRejectedValueOnce(new Error('disk full'));
    vi.spyOn(console, 'error').mockImplementationOnce(() => undefined);
    await app.store().putFoodLogs([log('new')]);
    expect(app.toast()).toBe('Not saved');
  });

  it('shows the new day when the app comes back after midnight, and keeps another day otherwise', async () => {
    const app = await start();
    await app.finish();
    app.store().setSelectedDate('2026-12-30');
    listeners.visibilitychange!();
    expect(app.store().selectedDate).toBe('2026-12-30');
    vi.setSystemTime(new Date(2027, 0, 3, 7));
    listeners.visibilitychange!();
    expect(app.store().selectedDate).toBe('2027-01-03');
  });

  it('starts with the newest weigh-ins', async () => {
    saved.weightEntries = Array.from({ length: 31 }, (_, i) => weighIn(`2026-12-${String(i + 1).padStart(2, '0')}`));
    const app = await start();
    await app.finish();
    page.visibilityState = 'hidden'; // writes the start-up copy at once
    listeners.visibilitychange!();
    page.visibilityState = 'visible';
    const dates = JSON.parse([...storage.values()][0]!).weightEntries.map((w: WeightEntry) => w.date);
    expect(dates).toHaveLength(30);
    expect(dates[0]).toBe('2026-12-31');
  });
});
