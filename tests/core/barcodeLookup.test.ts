import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FoodItem, FoodLogEntry } from '@/types/nutrition';

const native = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true },
  CapacitorHttp: { request: native.request },
}));

import { lookupBarcodeUnified } from '@/providers/registry';

const EMPTY = { customFoods: [], recipes: [], cachedFoods: [] };
const off = (code: string, kcal?: number) => ({
  code,
  product_name: 'Cottage cheese',
  nutriments: kcal
    ? { 'energy-kcal_100g': kcal, proteins_100g: 11, carbohydrates_100g: 1.5, fat_100g: 5 }
    : {},
});

/** What the sources know in a test */
let offProducts: Record<string, ReturnType<typeof off>>;
let retail: Record<string, number>;
let names: Record<string, string>;
let offStatus: number;
let usda: { gtinUpc: string; [key: string]: unknown }[];
const requests: string[] = [];

beforeEach(() => {
  offProducts = {};
  retail = {};
  names = {};
  offStatus = 200;
  usda = [];
  requests.length = 0;
  vi.stubGlobal('fetch', async (input: string) => {
    const url = decodeURIComponent(input);
    requests.push(url);
    if (url.includes('nal.usda.gov')) {
      // The search compares codes as texts
      const forms = [...url.matchAll(/gtinUpc:(\d+)/g)].map((m) => m[1]);
      return Response.json({ foods: usda.filter((f) => forms.includes(f.gtinUpc)) });
    }
    if (url.includes('search.openfoodfacts')) {
      const codes = /code:\(([^)]*)\)/.exec(url)![1]!.split(' OR ');
      return Response.json({ hits: codes.flatMap((c) => offProducts[c] ?? []) });
    }
    if (offStatus !== 200) return Response.json({}, { status: offStatus });
    const product = offProducts[/product\/(\d+)/.exec(url)![1]!];
    return Response.json({ status: product ? 1 : 0, product });
  });
  native.request.mockImplementation(async ({ url, data }: { url: string; data?: { q: string } }) => {
    requests.push(url);
    if (url.includes('chp.co.il')) {
      const code = /term=(\d+)/.exec(url)![1]!;
      const parts = { name_and_contents: names[code], manufacturer_and_barcode: `ברקוד: ${code}` };
      return { status: 200, data: JSON.stringify(names[code] ? [{ parts }] : []) };
    }
    const kcal = retail[data!.q];
    const row = (label: string, value: number) => ({ label, fields: [{ col_label: '100', value }] });
    const values = [row('אנרגיה', kcal!), row('חלבונים', 11), row('פחמימות', 1.5), row('שומנים', 5)];
    const item = { barcode: Number(data!.q), name: "קוטג' תנובה", gs: { Nutritional_Values: values } };
    return { status: 200, data: { data: kcal ? [item] : [] } };
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('barcode lookup', () => {
  const local = {
    id: 'custom:1',
    name: 'My cottage',
    barcode: '7290000000015',
    source: 'custom',
    per100g: { calories: 95, protein: 11, carbs: 1.5, fat: 5, fiber: 0 },
    servings: [{ id: '100g', label: '100g', grams: 100 }],
    updatedAt: '2026-01-01T00:00:00.000Z',
  } as FoodItem;

  it('answers from the phone without any request, also for a code with a wrong digit', async () => {
    const ctx = { ...EMPTY, customFoods: [local] };
    expect(await lookupBarcodeUnified('7290000000015', ctx)).toMatchObject({ via: 'local', food: { id: 'custom:1' } });
    expect(await lookupBarcodeUnified('1290000000015', ctx)).toMatchObject({
      via: 'local',
      barcode: '7290000000015',
      correctedFrom: '1290000000015',
    });
    expect(requests).toEqual([]);
  });

  it('finds a food that is only in the log', async () => {
    const entry = {
      foodId: 'gone', foodName: 'Old cottage', barcode: '7290000000022', source: 'off', grams: 100, quantity: 1,
      servingLabel: '100g', nutrients: local.per100g, createdAt: '2026-01-01T00:00:00.000Z',
    } as FoodLogEntry;
    const r = await lookupBarcodeUnified('7290000000022', { ...EMPTY, foodLogs: [entry] });
    expect(r).toMatchObject({ via: 'local', food: { name: 'Old cottage' } });
    expect(requests).toEqual([]);
  });

  it('asks the sources together and puts the answers in one food', async () => {
    offProducts['7290000000039'] = off('7290000000039', 97);
    retail['7290000000039'] = 95;
    const r = await lookupBarcodeUnified('7290000000039', EMPTY);
    expect(r).toMatchObject({ status: 'found', via: 'il-proxy', barcode: '7290000000039' });
    expect(r.food).toMatchObject({ name: 'Cottage cheese', nameHe: "קוטג' תנובה", per100g: { calories: 95 } });
    expect(r.doubtful).toBeUndefined();
  });

  it('finds an American product in USDA, whichever way the code is written', async () => {
    const nutrients = [[1008, 536], [1003, 7.14], [1005, 53.6], [1004, 32.1], [1110, 40]];
    usda = [
      {
        gtinUpc: '00084114903167', fdcId: 7, description: 'Jalapeno chips', servingSize: 28, servingSizeUnit: 'GRM',
        foodNutrients: nutrients.map(([nutrientId, value]) => ({ nutrientId, value })),
      },
    ];
    const r = await lookupBarcodeUnified('084114903167', EMPTY);
    expect(r).toMatchObject({ status: 'found', via: 'usda', food: { id: 'usda:7', per100g: { calories: 536, vitaminD: 1 } } });
    expect(r.food?.servings[0]).toMatchObject({ grams: 28, label: '1 serving (28g)' });
  });

  it('asks USDA for American codes only', async () => {
    for (const code of ['7290000000091', '4008400402222', '80177173']) await lookupBarcodeUnified(code, EMPTY);
    expect(requests.some((url) => url.includes('usda'))).toBe(false);
  });

  it('uses the search index when Open Food Facts limits the requests', async () => {
    offProducts['5449000000996'] = off('5449000000996', 95);
    offStatus = 429;
    expect(await lookupBarcodeUnified('5449000000996', EMPTY)).toMatchObject({ status: 'found', via: 'off' });
  });

  it('repairs a wrong digit only when the code itself is unknown', async () => {
    retail['7290000000046'] = 95;
    expect(await lookupBarcodeUnified('1290000000046', EMPTY)).toMatchObject({
      status: 'found',
      barcode: '7290000000046',
      correctedFrom: '1290000000046',
    });
    offProducts['1290000000053'] = off('1290000000053', 95);
    retail['7290000000053'] = 95;
    const own = await lookupBarcodeUnified('1290000000053', EMPTY);
    expect(own.barcode).toBe('1290000000053');
    expect(own.correctedFrom).toBeUndefined();
  });

  it('gives the name when nobody has the values, and remembers a miss', async () => {
    names['7290000000060'] = 'מים בטעם תפוח, 500 מ"ל';
    expect(await lookupBarcodeUnified('7290000000060', EMPTY)).toMatchObject({
      status: 'incomplete',
      food: { name: 'מים בטעם תפוח', incomplete: true },
    });
    expect((await lookupBarcodeUnified('7290000000077', EMPTY)).status).toBe('not_found');
    const sent = requests.length;
    expect((await lookupBarcodeUnified('7290000000077', EMPTY)).status).toBe('not_found');
    expect(requests.length).toBe(sent);
  });

  it('says offline when no source answers, and invalid for other texts', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')));
    native.request.mockRejectedValue(new Error('offline'));
    expect((await lookupBarcodeUnified('7290000000084', EMPTY)).status).toBe('offline');
    expect((await lookupBarcodeUnified('123', EMPTY)).status).toBe('invalid');
  });
});
