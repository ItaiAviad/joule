import { foodSubtitles } from '@/core/foodDb';
import { sumLogEntries } from '@/core/nutrition';
import { portionText } from '@/core/portions';
import type { FoodLogEntry, NutrientProfile } from '@/types/nutrition';

/** One food of a day with everything that was logged of it */
export interface FoodGroup {
  id: string;
  name: string;
  subtitles: string[];
  entries: FoodLogEntry[];
  /** "slice · 30g", or the weight of all of it together */
  portion: string;
  /** In order, each hour once */
  hours: number[];
  nutrients: NutrientProfile;
}

export function groupFoods(logs: FoodLogEntry[], combine = true): FoodGroup[] {
  const byFood = new Map<string, FoodLogEntry[]>();
  for (const entry of logs) {
    const id = combine ? `${entry.foodId}::${entry.foodName}` : entry.id;
    byFood.set(id, [...(byFood.get(id) ?? []), entry]);
  }
  return [...byFood].map(([id, entries]) => {
    const first = entries[0]!;
    const grams = entries.reduce((sum, e) => sum + e.grams, 0);
    return {
      id,
      name: first.foodName,
      subtitles: foodSubtitles({ ...first, nameHe: first.foodNameHe }),
      entries,
      portion:
        entries.length === 1
          ? portionText(first.servingLabel, first.grams)
          : grams > 0
            ? `${Math.round(grams).toLocaleString()}g`
            : '',
      hours: [...new Set(entries.map((e) => e.hour))].sort((a, b) => a - b),
      nutrients: sumLogEntries(entries),
    };
  });
}
