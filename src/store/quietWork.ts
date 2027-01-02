import { afterCheck, dueForCheck } from '@/core/foodRefresh';
import type { FoodItem } from '@/types/nutrition';
import { backUpDaily } from './autoBackup';
import { useAppStore } from './useAppStore';

/** Few at a time: the food databases are free, and the app may be back in a second */
const FOODS_AT_ONCE = 5;
const PAUSE_MS = 10 * 60_000;
let lastCheck = -Infinity;

async function checkOldFoods(signal: AbortSignal): Promise<void> {
  if (!navigator.onLine || Date.now() - lastCheck < PAUSE_MS) return;
  const due = dueForCheck(useAppStore.getState().cachedFoods, Date.now()).slice(0, FOODS_AT_ONCE);
  if (due.length === 0) return;
  lastCheck = Date.now();
  const { lookupRemote } = await import('@/providers/barcodeLookup');
  const checked = new Map<FoodItem, FoodItem>();
  await Promise.all(
    due.map(async (food) => {
      const { status, food: fresh, doubtful, correctedFrom, unsure } = await lookupRemote(food.barcode!, signal);
      if (signal.aborted || status === 'offline' || unsure) return;
      const certain = status === 'found' && !doubtful && !correctedFrom;
      checked.set(food, afterCheck(food, (certain && fresh) || null, new Date().toISOString()));
    })
  );
  if (!signal.aborted) await useAppStore.getState().replaceCachedFoods(checked);
}

/** Work that waits until the app is not on the screen, so it never slows a touch. */
export function startQuietWork(): void {
  let running: AbortController | undefined;
  document.addEventListener('visibilitychange', () => {
    running?.abort();
    if (document.visibilityState !== 'hidden') return;
    const { signal } = (running = new AbortController());
    void (async () => {
      await useAppStore.getState().hydrate();
      await backUpDaily();
      if (!signal.aborted) await checkOldFoods(signal);
    })().catch((err: unknown) => console.warn(err));
  });
}
