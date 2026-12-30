import type { FoodItem } from '@/types/nutrition';

export interface FoodProvider {
  id: string;
  label: string;
  search(query: string, signal?: AbortSignal): Promise<FoodItem[]>;
  lookupBarcode?(barcode: string, signal?: AbortSignal): Promise<FoodItem | null>;
}
