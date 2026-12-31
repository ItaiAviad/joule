import { parseFoodsDatabase } from '@/core/foodDb';
import type { FoodItem } from '@/types/nutrition';
import collected from './collectedFoods.json';

/**
 * Foods collected on-device (barcode scans, label scans, custom foods) and
 * committed back into the repo so every future build ships them offline.
 *
 * To update: Settings -> Backup & Export -> "Export Foods Database", then
 * replace `src/data/collectedFoods.json` with the downloaded file and commit.
 */
export const COLLECTED_FOODS: FoodItem[] = parseFoodsDatabase(collected).map((f) => ({
  ...f,
  origin: f.origin ?? 'seed',
}));
