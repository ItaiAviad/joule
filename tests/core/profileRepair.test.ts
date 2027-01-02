import { describe, expect, it } from 'vitest';
import { combineProducts } from '@/core/combineProducts';
import { assessProfile } from '@/core/foodCredibility';
import { dropImpossible, inferMissing, repairProfile } from '@/core/profileRepair';
import type { RetailProduct } from '@/core/retailProduct';

const US = { fiberInCarbs: true };

describe('repairs that one usual mistake explains', () => {
  it('puts the unit and the decimal point of the energy right', () => {
    expect(repairProfile({ calories: 463, protein: 0, carbs: 11, fat: 0 }).calories).toBeCloseTo(46.3);
    expect(repairProfile({ calories: 397, protein: 11, carbs: 1.5, fat: 5 }).calories).toBe(95);
  });

  it('scales macros of one serving beside the energy of 100 g (bread, bars)', () => {
    const bread = { calories: 250, protein: 3, carbs: 14, fat: 1.5, fiber: 2, sodium: 95 };
    const fixed = repairProfile(bread, { ...US, servingGrams: 28 });
    expect(fixed.calories).toBe(250);
    expect(fixed.protein).toBeCloseTo(10.7, 1);
    expect(fixed.carbs).toBeCloseTo(50, 1);
    expect(fixed.sodium).toBeCloseTo(339.3, 1);
  });

  it('changes nothing when no mistake fits or more than one does', () => {
    // Canned corn whose carbs are missing: near kJ, but not near enough
    const corn = { calories: 70, protein: 2.4, carbs: 0, fat: 1.2 };
    expect(repairProfile(corn)).toEqual(corn);
    // A serving of 24 g and kJ give the same factor
    const both = { calories: 418, protein: 5, carbs: 15, fat: 2 };
    expect(repairProfile(both, { servingGrams: 24 })).toEqual(both);
    const coffee = { calories: 267, protein: 8, carbs: 34, fat: 0.5, fiber: 17 };
    expect(repairProfile(coffee, { servingGrams: 45 })).toEqual(coffee);
  });

  it('takes an energy that no food has from the macros, and stays doubtful', () => {
    const pickles = assessProfile({ calories: 1000, protein: 1, carbs: 2, fat: 0, sodium: 1000 });
    expect(pickles.per100g.calories).toBe(12);
    expect(pickles.listed.calories).toBeUndefined();
    expect(pickles.score).toBeLessThan(0.7);
  });

  it('leaves the sodium open when it is a thousand times too small', () => {
    expect(repairProfile({ calories: 98, sodium: 0.2 }).sodium).toBeUndefined();
    expect(repairProfile({ calories: 0, sodium: 0.6 }).sodium).toBe(0.6); // mineral water
  });
});

describe('missing values that follow from the energy', () => {
  it('works out one macro, zeros and the energy', () => {
    expect(inferMissing({ calories: 489, protein: 13.3, fat: 21.8 }).carbs).toBeCloseTo(59.9, 1);
    expect(inferMissing({ calories: 828, fat: 92 })).toMatchObject({ protein: 0, carbs: 0 });
    expect(inferMissing({ calories: 1 })).toMatchObject({ protein: 0, carbs: 0, fat: 0 });
    expect(inferMissing({ protein: 11, carbs: 1.5, fat: 5 }).calories).toBe(95);
    // Fiber is beside the carbs in Europe and Israel, and a part of them in America
    const cereal = { protein: 10, carbs: 60, fat: 5, fiber: 10 };
    expect(inferMissing(cereal).calories).toBe(345);
    expect(inferMissing(cereal, US).calories).toBe(325);
  });

  it('invents nothing', () => {
    for (const p of [
      { calories: 263 },
      { calories: 0 },
      { calories: 400, protein: 10 },
      { calories: 486, protein: 8, sugar: 1.4, saturatedFat: 11 },
      { calories: 300, protein: 5, fat: 20, sugar: 60 }, // 25 g of carbs cannot hold 60 g of sugar
    ]) {
      expect(inferMissing(p)).toEqual(p);
    }
  });

  it('trusts a zero that the energy confirms, but not a value taken from it', () => {
    expect(assessProfile({ calories: 828, fat: 92 }).score).toBeGreaterThanOrEqual(0.8);
    expect(assessProfile({ calories: 489, protein: 13.3, fat: 21.8 }).score).toBeLessThan(0.8);
  });
});

describe('what counts as plausible', () => {
  it('accepts sweets with polyols, sauces with acids, and zero drinks that list details', () => {
    expect(assessProfile({ calories: 151, protein: 0, carbs: 63, fat: 0, sugar: 0 }).score).toBe(1);
    const chocolate = { calories: 461, protein: 6.9, carbs: 58, fat: 30.8, sugar: 7.7 };
    expect(assessProfile(chocolate).score).toBeLessThan(0.8);
    expect(assessProfile(chocolate, { polyols: 40 }).score).toBe(1);
    expect(assessProfile({ calories: 77, protein: 10, carbs: 3.2, fat: 0 }).score).toBeGreaterThanOrEqual(0.8);
    const zero = { calories: 0, protein: 0, carbs: 0, fat: 0 };
    expect(assessProfile({ ...zero, sodium: 10 }).score).toBe(1);
    expect(assessProfile(zero).score).toBeLessThan(0.8);
  });

  it('drops a part that is larger than the whole', () => {
    expect(dropImpossible({ fat: 13, saturatedFat: 23, transFat: 0.5, carbs: 10, sugar: 10.5 })).toEqual({
      fat: 13, transFat: 0.5, carbs: 10, sugar: 10.5,
    });
  });
});

describe('repairs and several sources', () => {
  const product = (source: string, per100g: RetailProduct['per100g']): RetailProduct => ({
    barcode: '7290000000015', name: 'Smoked sprats', source, per100g,
  });

  it('prefers a listed value to a worked out one', () => {
    const label = product('rami-levy', { calories: 200, protein: 10, fat: 12 });
    expect(combineProducts([label])).toMatchObject({ credible: false, product: { per100g: { carbs: 13 } } });
    const both = combineProducts([label, product('off', { calories: 201, protein: 10, fat: 12, carbs: 12.4 })])!;
    expect(both).toMatchObject({ credible: true, product: { source: 'off', per100g: { carbs: 12.4 } } });
  });

  it('can log a beer that lists only its energy and alcohol', () => {
    const beer = combineProducts([product('rami-levy', { calories: 42, alcohol: 3.9 })])!;
    expect(beer.score).toBeGreaterThanOrEqual(0.4);
    expect(beer.credible).toBe(false);
    expect(beer.product.per100g.carbs).toBeUndefined();
  });
});
