import { toDateKey } from '@/core/dates';
import { native } from '@/native';
import { useAppStore } from './useAppStore';

const DAY_KEY = 'joule_backup_day';

export const canAutoBackup = (): boolean => Boolean(native()?.saveBackup);

/** One file a day in Downloads/Joule; the Android app keeps the last 7. */
export async function backUpDaily(): Promise<void> {
  const bridge = native();
  const today = toDateKey();
  const { profile, foodLogs, weightEntries, customFoods, recipes, exportBackup } = useAppStore.getState();
  if (!bridge?.saveBackup || profile.autoBackup === false || localStorage.getItem(DAY_KEY) === today) return;
  // An empty app must not push out the files that still have the data
  if (![foodLogs, weightEntries, customFoods, recipes].some((list) => list.length > 0)) return;
  if (bridge.saveBackup(today, JSON.stringify(await exportBackup()))) localStorage.setItem(DAY_KEY, today);
}
