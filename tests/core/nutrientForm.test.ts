import { expect, it } from 'vitest';
import { EMPTY_VALUES, profileOf, valuesOf } from '@/core/nutrientForm';

it('calories come from the macros until they are typed', () => {
  const macros = { ...EMPTY_VALUES, protein: '10', carbs: '20', fat: '5' };
  expect(profileOf(macros).calories).toBe(165);
  expect(profileOf({ ...macros, calories: '150' }).calories).toBe(150);
  expect(profileOf({ ...macros, calories: '0' }).calories).toBe(0);
});

it('an empty nutrient stays unknown, a typed zero is known', () => {
  const profile = profileOf({ ...EMPTY_VALUES, sodium: '0', vitaminB12: '0.24' });
  expect(profile).toEqual({ calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sodium: 0, vitaminB12: 0.24 });
});

it('a serving becomes 100 g', () => {
  const profile = profileOf({ ...EMPTY_VALUES, calories: '90', protein: '3', sodium: '120' }, 100 / 30);
  expect(profile).toMatchObject({ calories: 300, protein: 10, sodium: 400 });
});

it('every nutrient of a stored food survives an edit', () => {
  const stored = { calories: 250, protein: 8.5, carbs: 30, fat: 11, fiber: 2, zinc: 1.5, vitaminD: 0.3, alcohol: 4 };
  expect(profileOf(valuesOf(stored))).toEqual(stored);
});
