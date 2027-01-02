import { toDateKey } from '@/core/dates';
import { sumLogEntries } from '@/core/nutrition';
import { native } from '@/native';
import type { DailyTargets, FoodLogEntry } from '@/types/nutrition';
import { useAppStore } from './useAppStore';

type Four = [calories: number, protein: number, carbs: number, fat: number];

export interface WidgetData {
  target: Four;
  /** Totals by day, from today on: at midnight the widget goes to the next one by itself */
  days: Record<string, Four>;
}

const four = (n: { calories: number; protein: number; carbs: number; fat: number }): Four =>
  [n.calories, n.protein, n.carbs, n.fat].map(Math.round) as Four;

export function widgetData(logs: FoodLogEntry[], targets: DailyTargets, today: string): WidgetData {
  const current = logs.filter((l) => l.date >= today);
  const days: WidgetData['days'] = {};
  for (const day of new Set(current.map((l) => l.date))) {
    days[day] = four(sumLogEntries(current.filter((l) => l.date === day)));
  }
  return { target: four(targets), days };
}

/** Sends the numbers of the home screen widget to the Android app when they change. */
export function keepWidgetCurrent(): void {
  const bridge = native();
  if (!bridge?.setWidget) return;
  let sent = '';
  let timer = 0;
  useAppStore.subscribe((now, before) => {
    if (!now.hydrated) return;
    if (before.hydrated && now.foodLogs === before.foodLogs && now.targets === before.targets) return;
    window.clearTimeout(timer);
    // After the motion of the tap that changed it
    timer = window.setTimeout(() => {
      const { foodLogs, targets } = useAppStore.getState();
      const data = JSON.stringify(widgetData(foodLogs, targets, toDateKey()));
      if (data !== sent) bridge.setWidget?.((sent = data));
    }, 500);
  });
}
