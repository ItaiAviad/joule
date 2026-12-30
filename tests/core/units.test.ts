import { describe, expect, it } from 'vitest';
import { fromGrams, fromKg, toGrams, toKg, UNIT_BY_ID } from '@/core/units';

describe('unit conversions', () => {
  it('converts oz, lb, tbsp, and cups accurately to and from grams', () => {
    expect(Math.round(toGrams(4, UNIT_BY_ID.oz.gramsPerUnit))).toBe(113);
    expect(fromGrams(100, UNIT_BY_ID.oz.gramsPerUnit)).toBeCloseTo(3.53, 2);
    expect(toGrams(2, UNIT_BY_ID.tbsp.gramsPerUnit)).toBe(30);
    expect(fromGrams(240, UNIT_BY_ID.cup.gramsPerUnit)).toBe(1);
    expect(Math.round(toGrams(1, UNIT_BY_ID.lb.gramsPerUnit))).toBe(454);
  });

  it('converts body weight between kg, lb, and st accurately', () => {
    expect(fromKg(80, 'lb')).toBeCloseTo(176.4, 1);
    expect(toKg(176.37, 'lb')).toBeCloseTo(80, 1);
    expect(fromKg(76.2, 'st')).toBeCloseTo(12, 1);
    expect(toKg(12, 'st')).toBeCloseTo(76.2, 1);
  });
});
