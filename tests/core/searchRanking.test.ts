import { describe, expect, it } from 'vitest';
import { mapOffProduct } from '@/providers/openFoodFacts';
import { nameAffinity, rankSearchResults } from '@/providers/registry';
import type { FoodItem } from '@/types/nutrition';

function remote(name: string, patch: Partial<FoodItem> = {}): FoodItem {
  return {
    id: `r:${name}`,
    name,
    source: 'off',
    per100g: { calories: 800, protein: 0, carbs: 0, fat: 90, fiber: 0 },
    servings: [{ id: '100g', label: '100g', grams: 100, isDefault: true }],
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...patch,
  };
}

const EMPTY = { customFoods: [], recipes: [], cachedFoods: [] };

describe('search ranking', () => {
  it('scores foods that are the query above foods that merely contain it', () => {
    expect(nameAffinity('olive oil', 'Oil, olive, extra virgin')).toBeGreaterThan(0);
    expect(nameAffinity('olive oil', 'Olive Oil')).toBeGreaterThan(0);
    expect(nameAffinity('olive oil', 'Lamb, fried in olive oil')).toBeLessThan(0);
    expect(nameAffinity('olive oil', 'Mayonnaise, reduced fat, with olive oil')).toBeLessThan(0);
  });

  it('surfaces generic global results for a generic query instead of Israeli dishes', () => {
    const results = rankSearchResults('olive oil', EMPTY, [
      remote('Lamb, fried in olive oil', { source: 'binat', brand: 'BINAT (Israel MOH)' }),
      remote('Veal, fried in olive oil', { source: 'binat', brand: 'BINAT (Israel MOH)' }),
      remote('Oil, olive, extra virgin', { source: 'usda', brand: 'USDA' }),
      remote('Olive Oil', { brand: 'Colavita', barcode: '0039153010017' }),
    ]);
    const names = results.map((r) => r.name);
    const lamb = names.indexOf('Lamb, fried in olive oil');
    expect(names.indexOf('Oil, olive, extra virgin')).toBeLessThan(lamb);
    expect(names.indexOf('Olive Oil')).toBeLessThan(lamb);
    expect(names.slice(0, 3)).toContain('Oil, olive, extra virgin');
  });

  it("puts the user's own and previously logged foods first", () => {
    const mine = remote('Olive oil (my bottle)', { id: 'custom_1', source: 'custom', isCustom: true });
    const results = rankSearchResults('olive oil', { ...EMPTY, customFoods: [mine] }, [
      remote('Olive Oil', { brand: 'Colavita' }),
    ]);
    expect(results[0]!.id).toBe('custom_1');
  });
});

describe('Open Food Facts mapping', () => {
  it('accepts the search API shape (brands as a tagged array)', () => {
    const food = mapOffProduct({
      code: '0039153010017',
      product_name: 'Olive Oil',
      brands: ['xx:Colavita', 'xx:Colavita Usa Llc'],
      nutriments: { 'energy-kcal_100g': 800, fat_100g: 93.3 },
    });
    expect(food?.brand).toBe('Colavita');
    expect(food?.per100g.calories).toBe(800);
    expect(food?.incomplete).toBeUndefined();
  });

  it('derives per-100g values from kJ, per-serving data and salt', () => {
    const food = mapOffProduct({
      code: '7290000000001',
      product_name_he: 'חטיף',
      brands: 'Osem, Nestle',
      serving_quantity: 50,
      nutriments: { 'energy-kj_100g': 2092, proteins_serving: 5, salt_100g: 1.5, cholesterol_100g: 0.01 },
    });
    expect(food?.name).toBe('חטיף');
    expect(food?.brand).toBe('Osem');
    expect(food?.per100g.calories).toBe(500);
    expect(food?.per100g.protein).toBe(10);
    expect(food?.per100g.sodium).toBe(600);
    expect(food?.per100g.cholesterol).toBe(10);
  });

  it('flags a named product without nutrition as incomplete instead of a 0 kcal hit', () => {
    const food = mapOffProduct({ code: '7290004125417', product_name: 'גיל', brands: 'תנובה' });
    expect(food?.incomplete).toBe(true);
    expect(mapOffProduct({ code: '123' })).toBeNull();
  });
});

describe('edited foods', () => {
  it('show only the local copy, even when renamed and listed remotely under other ids', () => {
    const original = remote('Protein bar', { id: 'off:1', barcode: '7290000066318' });
    const edited: FoodItem = {
      ...original,
      name: 'Gym snack',
      source: 'custom',
      isCustom: true,
      userEdited: true,
    };
    const otherSource = remote('Protein bar', { id: 'usda:9', barcode: '7290000066318' });
    const ctx = { ...EMPTY, customFoods: [edited] };
    const search = (q: string) =>
      rankSearchResults(q, ctx, [original, otherSource]).filter((f) => f.barcode === edited.barcode);
    expect(search('protein bar')).toEqual([]);
    expect(search('gym snack')).toEqual([edited]);
  });
});
