import { describe, expect, it } from 'vitest';
import { nutrientTarget } from '@/core/nutrientsCatalog';

const base = { calories: 2000, protein: 150, carbs: 200, fat: 60 };

describe('nutrientTarget', () => {
  it('reads calories, macros and fiber from their own fields', () => {
    expect(nutrientTarget({ ...base, fiber: 30 }, 'protein')).toBe(150);
    expect(nutrientTarget({ ...base, fiber: 30 }, 'fiber')).toBe(30);
    expect(nutrientTarget(base, 'fiber')).toBeUndefined();
  });

  it('uses the reference until the user sets a target', () => {
    expect(nutrientTarget(base, 'sodium')).toBe(2300);
    expect(nutrientTarget({ ...base, other: { sodium: 1500 } }, 'sodium')).toBe(1500);
    expect(nutrientTarget(base, 'sugar')).toBeUndefined();
    expect(nutrientTarget({ ...base, other: { sugar: 40 } }, 'sugar')).toBe(40);
  });
});
