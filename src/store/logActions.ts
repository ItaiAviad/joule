import { buildLogEntry } from '@/core/portions';
import type { FoodItem, FoodLogEntry, LastPortion } from '@/types/nutrition';
import { useAppStore } from './useAppStore';
import { showUndo } from './useToast';

const store = () => useAppStore.getState();

/** Every change to logged foods goes through here, so each one shows its toast and offers Undo. */
export function addLogs(entries: FoodLogEntry[]): void {
  void store().putFoodLogs(entries);
  showUndo('Logged', () => void store().deleteFoodLogs(entries.map((e) => e.id)));
}

/** Logs a portion of a food and remembers both for the next time. */
export function logFood(
  food: FoodItem,
  portion: LastPortion,
  when: { date: string; hour: number; minute: number }
): void {
  addLogs([buildLogEntry(food, portion, when)]);
  void store().cacheFood(food);
  void store().rememberPortion(food.id, portion);
}

export function deleteLogs(entries: FoodLogEntry[]): void {
  void store().deleteFoodLogs(entries.map((e) => e.id));
  showUndo('Deleted', () => void store().putFoodLogs(entries));
}

/** Copies keep their own hours unless `hour` is given. A copy in the same hour goes directly below its food. */
export function copyLogs(entries: FoodLogEntry[], date: string, hour?: number): void {
  const now = Date.now();
  addLogs(
    entries.map((e, i) => ({
      ...e,
      id: `log_${now}_${i}_${Math.random().toString(36).slice(2, 7)}`,
      date,
      hour: hour ?? e.hour,
      // The newest food of an hour is on top, so the copy is a moment older than its original
      createdAt: new Date(
        date === e.date && (hour ?? e.hour) === e.hour ? Date.parse(e.createdAt) - 1 : now
      ).toISOString(),
    }))
  );
}

/** Saves changes to one entry; a save that changes nothing stays silent. */
export function updateLog(before: FoodLogEntry, after: FoodLogEntry): void {
  if (JSON.stringify(before) === JSON.stringify(after)) return;
  void store().putFoodLogs([after]);
  showUndo('Updated', () => void store().putFoodLogs([before]));
}

export function moveLogs(entries: FoodLogEntry[], hour: number): void {
  void store().putFoodLogs(entries.map((e) => ({ ...e, hour })));
  showUndo('Moved', () => void store().putFoodLogs(entries));
}
