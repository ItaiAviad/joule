import { describe, expect, it } from 'vitest';
import { assessProfile, profilesAgree } from '@/core/foodCredibility';
import { combineProducts, nameQuality } from '@/core/combineProducts';
import type { RetailProduct } from '@/core/retailProduct';

const COTTAGE = { calories: 95, protein: 11, carbs: 1.5, fat: 5 };
const product = (source: string, patch: Partial<RetailProduct> = {}): RetailProduct => ({
  barcode: '7290004127329',
  name: 'Cottage cheese',
  per100g: COTTAGE,
  source,
  ...patch,
});

describe('credibility of one product', () => {
  it('trusts values that fit together', () => {
    for (const p of [
      COTTAGE,
      { calories: 534, protein: 17, carbs: 49, fat: 30 },
      { calories: 884, protein: 0, carbs: 0, fat: 100 }, // oil
      { calories: 246, protein: 9.9, carbs: 36.3, fat: 4, fiber: 8.8 }, // fiber beside the carbs
      { calories: 334, protein: 10, carbs: 75, fat: 6, fiber: 30 }, // fiber inside the carbs
    ]) {
      expect(assessProfile(p)).toMatchObject({ score: 1, complete: true });
    }
  });

  it('doubts impossible values', () => {
    expect(assessProfile({ calories: 400, protein: 60, carbs: 60, fat: 20 }).score).toBeLessThan(0.5);
    expect(assessProfile({ calories: 50, protein: 20, carbs: 40, fat: 20 }).score).toBeLessThan(0.5);
    expect(assessProfile({ calories: 1500, protein: 5, carbs: 5, fat: 5 }).score).toBeLessThan(0.3);
    expect(assessProfile({ calories: 45, protein: 0, carbs: 11, fat: 0, sugar: 30 }).score).toBeLessThan(0.9);
  });

  it('is easy on beer and polyols, and careful with four zeros', () => {
    expect(assessProfile({ calories: 43, protein: 0.5, carbs: 3.6, fat: 0 }).score).toBeGreaterThan(0.7);
    expect(assessProfile({ calories: 370, protein: 30, carbs: 35, fat: 15 }).score).toBeGreaterThan(0.7);
    const zero = assessProfile({ calories: 0, protein: 0, carbs: 0, fat: 0 });
    expect(zero.score).toBeLessThan(0.8);
    expect(zero.score).toBeGreaterThan(0.5);
  });

  it('knows missing values from zeros', () => {
    expect(assessProfile({ calories: 95, protein: 11 })).toMatchObject({ complete: false });
    expect(assessProfile({}).score).toBe(0);
  });

  it('puts wrong units right', () => {
    expect(assessProfile({ ...COTTAGE, calories: 397 }).per100g.calories).toBe(95); // kJ as kcal
    expect(assessProfile({ ...COTTAGE, calories: 23 }).per100g.calories).toBe(96); // divided twice
    expect(assessProfile({ ...COTTAGE, sodium: 350_000 }).per100g.sodium).toBe(350);
  });

  it('compares only what both list', () => {
    expect(profilesAgree(COTTAGE, { calories: 98, protein: 11 })).toBe(true);
    expect(profilesAgree(COTTAGE, { calories: 98 })).toBe(false);
    expect(profilesAgree(COTTAGE, { ...COTTAGE, calories: 238 })).toBe(false);
  });
});

describe('combining sources', () => {
  it('takes the label data and fills only what it does not list', () => {
    const r = combineProducts([
      product('off', { per100g: { ...COTTAGE, calories: 97, sodium: 360, fiber: 0.2 }, brand: 'Tnuva' }),
      product('rami-levy', { per100g: { ...COTTAGE, sodium: 350 } }),
    ])!;
    expect(r.credible).toBe(true);
    expect(r.full).toBe(true);
    expect(r.product).toMatchObject({ source: 'rami-levy', brand: 'Tnuva' });
    expect(r.product.per100g).toMatchObject({ calories: 95, sodium: 350, fiber: 0.2 });
  });

  it('never mixes values of a food that does not agree (cooked against dry pasta)', () => {
    const r = combineProducts([
      product('off', { per100g: { calories: 158, protein: 5, carbs: 32, fat: 0.8, fiber: 1.6 } }),
      product('rami-levy', { per100g: { calories: 349, protein: 11, carbs: 71, fat: 1.5 } }),
    ])!;
    expect(r.product.per100g).toMatchObject({ calories: 349 });
    expect(r.product.per100g.fiber).toBeUndefined();
  });

  it('prefers the consistent source over the trusted one', () => {
    const r = combineProducts([
      product('rami-levy', { per100g: { calories: 95, protein: 11, carbs: 60, fat: 50 } }),
      product('off'),
    ])!;
    expect(r.product).toMatchObject({ source: 'off', per100g: COTTAGE });
  });

  it('lets two sources that agree win over a third one', () => {
    const other = { calories: 200, protein: 11, carbs: 28, fat: 5 };
    const r = combineProducts([product('rami-levy', { per100g: other }), product('off'), product('usda')])!;
    expect(r.product.per100g.calories).toBe(95);
    // The same source twice is one opinion
    const twice = combineProducts([product('rami-levy', { per100g: other }), product('off'), product('off')])!;
    expect(twice.product.per100g.calories).toBe(200);
  });

  it('completes a record with a missing macro and repairs sodium in grams', () => {
    const r = combineProducts([
      product('rami-levy', { per100g: { calories: 95, protein: 11, fat: 5, sodium: 0.35 } }),
      product('off', { per100g: { ...COTTAGE, sodium: 350 } }),
    ])!;
    expect(r.credible).toBe(true);
    expect(r.product.per100g).toMatchObject({ carbs: 1.5, sodium: 350 });
  });

  it('is not credible without macros, and is null without products', () => {
    expect(combineProducts([product('off', { per100g: {} })])).toMatchObject({ credible: false, score: 0 });
    expect(combineProducts([])).toBeNull();
  });

  it('picks descriptive names and a sane serving', () => {
    expect(nameQuality('123 45')).toBe(0);
    expect(nameQuality('Tnuva', 'Tnuva')).toBeLessThan(nameQuality('Cottage cheese', 'Tnuva'));
    const r = combineProducts([
      product('rami-levy', { name: 'mamulada milk choco tut 100 bdz', nameHe: 'ממולדה שוקולד חלב תות', servingGrams: 850 }),
      product('off', { name: 'بسكوت حلقات سمسم', servingGrams: 20, servingLabel: '1 serving (20g)' }),
    ])!;
    expect(r.product).toMatchObject({ name: 'ממולדה שוקולד חלב תות', nameHe: undefined, servingGrams: 20 });
    const named = combineProducts([product('rami-levy', { name: 'Greek yogurt', nameHe: 'יוגורט יווני' })])!;
    expect(named.product).toMatchObject({ name: 'Greek yogurt', nameHe: 'יוגורט יווני' });
  });
});
