import type { FoodItem, FoodOrigin, FoodSource, NutrientProfile, ServingOption } from '../types/nutrition';
import type { RetailProduct } from './retailProduct';

const ORIGIN: Record<string, { prefix: string; source: FoodSource; origin: FoodOrigin }> = {
  off: { prefix: 'off', source: 'off', origin: 'off' },
  usda: { prefix: 'usda', source: 'usda', origin: 'usda' },
};
const RETAIL = { prefix: 'il', source: 'local', origin: 'il-proxy' } as const;

/** Milligrams of less than 10 keep a decimal, as the iron of a cereal does */
const rounded = (key: string, n: number) =>
  key === 'calories' || (key === 'sodium' && n >= 10) ? Math.round(n) : Math.round(n * 10) / 10;

/** The food record of a product. A product without energy and macros comes back as `incomplete`. */
export function productToFood(p: RetailProduct, barcode: string): FoodItem {
  const from = ORIGIN[p.source ?? ''] ?? RETAIL;
  const per100g: NutrientProfile = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
  for (const [key, value] of Object.entries(p.per100g) as [keyof NutrientProfile, number | undefined][]) {
    if (value !== undefined && Number.isFinite(value)) per100g[key] = rounded(key, Math.max(0, value));
  }
  const { calories, protein, carbs, fat } = p.per100g;
  const known = [calories, protein, carbs, fat].filter((v) => v !== undefined);
  // Water and diet drinks list four zeros; an empty record lists nothing
  const incomplete = known.length < 4 && !known.some((v) => v > 0);

  const servings: ServingOption[] = [{ id: '100g', label: '100g', grams: 100, isDefault: true }];
  if (p.servingGrams && p.servingGrams > 0 && p.servingGrams !== 100) {
    delete servings[0]!.isDefault;
    servings.unshift({
      id: 'serving',
      label: p.servingLabel || `1 serving (${p.servingGrams}g)`,
      grams: p.servingGrams,
      isDefault: true,
    });
  }

  const name = (p.name || p.nameHe || p.brand || barcode).trim();
  const nameHe = p.nameHe?.trim();
  return {
    id: `${from.prefix}:${p.sourceId ?? barcode}`,
    name,
    nameHe: nameHe && nameHe !== name ? nameHe : undefined,
    brand: p.brand?.trim() || undefined,
    barcode,
    source: from.source,
    origin: from.origin,
    per100g,
    servings,
    incomplete: incomplete || undefined,
    updatedAt: new Date().toISOString(),
  };
}
