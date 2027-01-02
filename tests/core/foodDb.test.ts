import { describe, expect, it } from 'vitest';
import {
  foodDetail,
  buildFoodsDatabase,
  dedupeFoods,
  findByBarcode,
  isFoodsDatabaseFile,
  mergeFoodPools,
  parseFoodsDatabase,
  selectCacheEvictions,
} from '@/core/foodDb';
import type { FoodItem } from '@/types/nutrition';

function food(patch: Partial<FoodItem> & { id: string }): FoodItem {
  return {
    name: patch.id,
    source: 'off',
    per100g: { calories: 100, protein: 5, carbs: 10, fat: 3, fiber: 1 },
    servings: [{ id: '100g', label: '100g', grams: 100, isDefault: true }],
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...patch,
  };
}

describe('food database lifecycle', () => {
  it('dedupes by id and by normalized barcode, first wins', () => {
    const out = dedupeFoods([
      food({ id: 'custom_1', barcode: '036000291452', name: 'mine' }),
      food({ id: 'off:0036000291452', barcode: '0036000291452' }),
      food({ id: 'custom_1', name: 'dupe id' }),
      food({ id: 'x' }),
    ]);
    expect(out.map((f) => f.name)).toEqual(['mine', 'x']);
  });

  it('finds barcodes regardless of UPC/EAN form', () => {
    const pool = [food({ id: 'a', barcode: '0036000291452' })];
    expect(findByBarcode('036000291452', pool)?.id).toBe('a');
    expect(findByBarcode('', pool)).toBeNull();
  });

  it('lets fresher bundled seed data replace a stale cached copy', () => {
    const seed = food({ id: 'seed:milk', name: 'seed v2', updatedAt: '2026-06-01T00:00:00.000Z' });
    const stale = food({ id: 'seed:milk', name: 'cached v1', updatedAt: '2026-01-01T00:00:00.000Z' });
    const pool = mergeFoodPools({ customFoods: [], cachedFoods: [stale], seedFoods: [seed] });
    expect(pool.map((f) => f.name)).toEqual(['seed v2']);
  });

  it('never lets seed data overwrite user edits', () => {
    const seed = food({ id: 'seed:milk', name: 'seed v2', barcode: '7290004131074', updatedAt: '2026-06-01T00:00:00.000Z' });
    const edited = food({ id: 'seed:milk', name: 'edited', userEdited: true });
    const custom = food({ id: 'custom_9', name: 'my milk', barcode: '7290004131074', source: 'custom', isCustom: true });
    expect(
      mergeFoodPools({ customFoods: [], cachedFoods: [edited], seedFoods: [seed] }).map((f) => f.name)
    ).toEqual(['edited']);
    expect(
      mergeFoodPools({ customFoods: [custom], cachedFoods: [], seedFoods: [seed] }).map((f) => f.name)
    ).toEqual(['my milk']);
  });

  it('evicts only unprotected cache entries, oldest first', () => {
    const cached = [
      food({ id: 'new' }),
      food({ id: 'scanned', barcode: '7290004127329' }),
      food({ id: 'logged' }),
      food({ id: 'old' }),
    ];
    const evicted = selectCacheEvictions(cached, 2, (f) => f.id === 'logged');
    expect(evicted.map((f) => f.id)).toEqual(['old', 'new']);
    expect(selectCacheEvictions(cached, 10)).toEqual([]);
  });

  it('builds a stable, seed-ready foods database file', () => {
    const file = buildFoodsDatabase({
      appName: 'Joule',
      exportedAt: '2026-12-31T00:00:00.000Z',
      customFoods: [
        food({ id: 'custom_2', source: 'custom', isCustom: true, barcode: ' 7290004127329 ', userEdited: true }),
      ],
      cachedFoods: [
        food({ id: 'off:1', origin: 'off' }),
        food({ id: 'off:empty', per100g: { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 } }),
        food({ id: 'seed:rice' }),
        food({ id: 'recipe:r1', source: 'recipe', isRecipe: true }),
      ],
      bundledFoods: [food({ id: 'bundled_old' }), food({ id: 'off:1', name: 'older bundled copy' })],
    });
    expect(file.kind).toBe('joule-foods');
    expect(file.foods.map((f) => f.id)).toEqual(['bundled_old', 'custom_2', 'off:1']);
    const custom = file.foods.find((f) => f.id === 'custom_2')!;
    expect(custom.source).toBe('local');
    expect(custom.origin).toBe('manual');
    expect(custom.barcode).toBe('7290004127329');
    expect(custom.isCustom).toBeUndefined();
    expect(custom.userEdited).toBeUndefined();
    expect(file.foods.find((f) => f.id === 'off:1')!.name).toBe('off:1');
  });

  it('round-trips and validates foods database files', () => {
    const file = buildFoodsDatabase({ appName: 'Joule', customFoods: [food({ id: 'a' })], cachedFoods: [] });
    const parsed = JSON.parse(JSON.stringify(file)) as unknown;
    expect(isFoodsDatabaseFile(parsed)).toBe(true);
    expect(parseFoodsDatabase(parsed).map((f) => f.id)).toEqual(['a']);
    expect(parseFoodsDatabase({ kind: 'joule-foods', foods: [{ id: 'broken' }, null] })).toEqual([]);
    expect(isFoodsDatabaseFile({ foodLogs: [] })).toBe(false);
  });
});

describe('the text behind a food name', () => {
  it.each([
    [{ name: 'Olive oil', brand: 'Yad Mordechai, Strauss' }, 'Yad Mordechai'],
    [{ name: "קוטג' תנובה 5%", brand: 'תנובה', nameHe: undefined }, undefined],
    [{ name: 'Cottage Cheese 3% (Tnuva)', nameHe: "קוטג' 3% תנובה", brand: 'Tnuva' }, undefined],
    [{ name: 'Nutella', brand: 'nutella' }, undefined],
    [{ name: 'Chicken bowl', brand: 'Recipe', source: 'recipe' as const }, undefined],
  ])('%j', (food, text) => {
    expect(foodDetail({ source: 'off' as const, ...food })).toBe(text);
  });
});
