import { describe, expect, it } from 'vitest';
import { computeAgeFromBirthDate } from '@/core/dates';
import {
  cmToFeetInches,
  feetInchesToCm,
  fromGrams,
  fromKg,
  toGrams,
  toKg,
  MEASUREMENT_UNITS,
} from '@/core/units';

const gramsPer = (id: string) => MEASUREMENT_UNITS.find((u) => u.id === id)!.gramsPerUnit;

describe('unit conversions', () => {
  it('converts oz, lb, tbsp, and cups accurately to and from grams', () => {
    expect(Math.round(toGrams(4, gramsPer('oz')))).toBe(113);
    expect(fromGrams(100, gramsPer('oz'))).toBeCloseTo(3.53, 2);
    expect(toGrams(2, gramsPer('tbsp'))).toBe(30);
    expect(fromGrams(240, gramsPer('cup'))).toBe(1);
    expect(Math.round(toGrams(1, gramsPer('lb')))).toBe(454);
  });

  it('converts body weight and height between metric and imperial accurately', () => {
    expect(fromKg(80, 'lb')).toBeCloseTo(176.4, 1);
    expect(toKg(176.37, 'lb')).toBeCloseTo(80, 1);
    expect(fromKg(76.2, 'st')).toBeCloseTo(12, 1);
    expect(toKg(12, 'st')).toBeCloseTo(76.2, 1);
    expect(cmToFeetInches(180)).toEqual({ feet: 5, inches: 11 });
    expect(feetInchesToCm(5, 11)).toBe(180);
  });

  it('computes age accurately from birth date', () => {
    const ref = new Date(2026, 5, 15); // June 15, 2026
    expect(computeAgeFromBirthDate('2000-06-14', ref)).toBe(26);
    expect(computeAgeFromBirthDate('2000-06-16', ref)).toBe(25);
  });
});
