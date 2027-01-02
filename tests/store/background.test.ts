import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_TARGETS } from '@/storage/adapter';
import type { FoodLogEntry } from '@/types/nutrition';

const state = {
  profile: {} as { autoBackup?: boolean },
  foodLogs: [{}], weightEntries: [], customFoods: [], recipes: [] as unknown[],
  exportBackup: vi.fn(async () => ({ app: 'Joule' })),
};
vi.mock('@/store/useAppStore', () => ({ useAppStore: { getState: () => state } }));
const saveBackup = vi.fn((_day: string, _text: string) => true);
vi.mock('@/native', () => ({ native: () => ({ saveBackup }) }));
const { backUpDaily } = await import('@/store/autoBackup');
const { widgetData } = await import('@/store/widget');

const saved = new Map<string, string>();
beforeEach(() => {
  saved.clear();
  saveBackup.mockClear();
  state.profile = {};
  state.foodLogs = [{}];
  vi.stubGlobal('localStorage', { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) });
});

describe('daily backup', () => {
  it('writes one file a day', async () => {
    await backUpDaily();
    await backUpDaily();
    expect(saveBackup).toHaveBeenCalledOnce();
    expect(saveBackup.mock.calls[0]![1]).toBe('{"app":"Joule"}');
  });

  it('tries again when the file was not written', async () => {
    saveBackup.mockReturnValueOnce(false);
    await backUpDaily();
    await backUpDaily();
    expect(saveBackup).toHaveBeenCalledTimes(2);
  });

  it('writes nothing when it is off or the app is empty', async () => {
    state.profile = { autoBackup: false };
    await backUpDaily();
    state.profile = {};
    state.foodLogs = [];
    await backUpDaily();
    expect(saveBackup).not.toHaveBeenCalled();
  });
});

it('the widget gets the totals of today and of planned days', () => {
  const log = (date: string, calories: number) =>
    ({ date, nutrients: { calories, protein: 10.4, carbs: 0, fat: 0, fiber: 0 } }) as FoodLogEntry;
  const { target, days } = widgetData(
    [log('2027-01-02', 100.4), log('2027-01-02', 50), log('2027-01-03', 80), log('2027-01-01', 999)],
    DEFAULT_TARGETS,
    '2027-01-02'
  );
  expect(target[0]).toBe(DEFAULT_TARGETS.calories);
  expect(days).toEqual({ '2027-01-02': [150, 21, 0, 0], '2027-01-03': [80, 10, 0, 0] });
});
