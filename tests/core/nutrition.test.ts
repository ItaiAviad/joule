import { describe, expect, it } from 'vitest';
import { displayAmount, preciseAmount, totalAmount,
  computeRecipeNutrition,
  estimateCaloriesFromMacros,
  scaleNutrients,
  sumNutrients,
} from '@/core/nutrition';
import type { Recipe } from '@/types/nutrition';

describe('nutrition math', () => {
  it('scales per-100g nutrients accurately', () => {
    const res = scaleNutrients(
      { calories: 165, protein: 31, carbs: 0, fat: 3.6, fiber: 0, sodium: 74 },
      180
    );
    expect(res.calories).toBe(297);
    expect(res.protein).toBe(55.8);
    expect(res.fat).toBe(6.5);
    expect(res.sodium).toBe(133.2);
  });

  it('computes recipe per-serving and per-100g with cooked weight override', () => {
    const recipe: Recipe = {
      id: 'r1',
      name: 'Protein Oats',
      servingsCount: 2,
      cookedWeightGrams: 400,
      ingredients: [
        {
          id: 'i1',
          foodId: 'oats',
          foodName: 'Oats',
          grams: 100,
          per100g: { calories: 380, protein: 13, carbs: 68, fat: 6.5, fiber: 10 },
        },
        {
          id: 'i2',
          foodId: 'whey',
          foodName: 'Whey',
          grams: 60,
          per100g: { calories: 380, protein: 78, carbs: 6, fat: 4.5, fiber: 1 },
        },
      ],
      createdAt: '',
      updatedAt: '',
    };

    const stats = computeRecipeNutrition(recipe);
    expect(stats.totalGrams).toBe(400);
    expect(stats.servingGrams).toBe(200);
    expect(stats.total.calories).toBe(608);
    expect(stats.perServing.calories).toBe(304);
    expect(stats.per100g.calories).toBe(152);
    expect(stats.perServing.protein).toBe(29.9);
  });

  it('sums nutrients and estimates calories from macros', () => {
    const total = sumNutrients([
      { calories: 200, protein: 20, carbs: 15, fat: 5, fiber: 3 },
      { calories: 350, protein: 30, carbs: 40, fat: 8, fiber: 5 },
    ]);
    expect(total.calories).toBe(550);
    expect(total.protein).toBe(50);
    expect(estimateCaloriesFromMacros(30, 40, 10)).toBe(370);
  });
});

describe('decimals', () => {
  it('has them in a day only for small numbers', () => {
    expect([2.44, 9.96, 55.8, 1234.5].map(totalAmount)).toEqual(['2.4', '10', '56', '1,235']);
  });
  it('compares one food with its package', () => {
    expect([12.52, 99.96].map((n) => preciseAmount(n, 'g'))).toEqual(['12.5', '100']);
    expect([75.3, 2.14].map((n) => preciseAmount(n, 'mg'))).toEqual(['75', '2.1']);
  });
});

describe('displayAmount', () => {
  it('shows whole numbers but keeps one decimal below 1', () => {
    expect([25.2, 3.5, 1.04, 0.44, 0.97, 0].map(displayAmount)).toEqual([25, 4, 1, 0.4, 1, 0]);
  });
});
