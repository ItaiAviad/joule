import type { FoodLogEntry } from '@/types/nutrition';
import { useAppStore } from './useAppStore';
import { showUndo } from './useToast';

const store = () => useAppStore.getState();

/** Every change to logged foods that a slip can cause goes through here, so each one offers Undo. */
export function deleteLogs(entries: FoodLogEntry[]): void {
  void store().deleteFoodLogs(entries.map((e) => e.id));
  showUndo('Deleted', () => void store().putFoodLogs(entries));
}

/** Copies keep their own hours unless `hour` is given. */
export function copyLogs(entries: FoodLogEntry[], date: string, hour?: number): void {
  const now = Date.now();
  const copies = entries.map((e, i) => ({
    ...e,
    id: `log_${now}_${i}_${Math.random().toString(36).slice(2, 7)}`,
    date,
    hour: hour ?? e.hour,
    createdAt: new Date(now).toISOString(),
  }));
  void store().putFoodLogs(copies);
  showUndo('Logged', () => void store().deleteFoodLogs(copies.map((c) => c.id)));
}

export function moveLogs(entries: FoodLogEntry[], hour: number): void {
  void store().putFoodLogs(entries.map((e) => ({ ...e, hour })));
  showUndo('Moved', () => void store().putFoodLogs(entries));
}
