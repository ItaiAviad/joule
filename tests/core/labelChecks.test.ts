import { describe, expect, it } from 'vitest';
import { otherReadings, settleReadings } from '@/core/labelChecks';
import { repairNames } from '@/core/labelWords';

describe('label cross-checks', () => {
  it('knows other readings of the same digits only', () => {
    expect(otherReadings(75)).toEqual([7.5]);
    expect(otherReadings(169)).toEqual([16, 16.9, 1.69]);
    expect(otherReadings(8.99)).toEqual([8.9]);
    expect(otherReadings(8)).toEqual([]);
  });
  it('repairs a lost point with the ratio of the columns', () => {
    const out = settleReadings(
      {
        fat: { value: 33, other: 8.3 },
        carbs: { value: 53, other: 13.3 },
        protein: { value: 6.8, other: 1.7 },
        fiber: { value: 44, other: 1.1 },
        saturatedFat: { value: 31, other: 0.8 },
      },
      100
    );
    expect(out).toMatchObject({ fiber: 4.4, saturatedFat: 3.1, fat: 33, carbs: 53 });
  });
  it('repairs a macro when only one reading fits the energy', () => {
    const read = { calories: { value: 190 }, protein: { value: 7 }, carbs: { value: 8 }, fat: { value: 169 } };
    expect(settleReadings(read, 32).fat).toBe(16);
  });
  it('changes nothing when the energy does not prove a reading', () => {
    const read = { calories: { value: 300 }, protein: { value: 7 }, carbs: { value: 20 }, fat: { value: 3 } };
    expect(settleReadings(read, 100)).toEqual({ calories: 300, protein: 7, carbs: 20, fat: 3 });
  });
  it('leaves out what is more than the food or than its parent', () => {
    expect(settleReadings({ carbs: { value: 1500 } }, 100).carbs).toBeUndefined();
    expect(settleReadings({ carbs: { value: 3 }, sugar: { value: 29 } }, 100).sugar).toBe(2.9);
    expect(settleReadings({ carbs: { value: 5 }, sugar: { value: 62 } }, 100).sugar).toBeUndefined();
  });
});

describe('name repair', () => {
  it('fixes look-alike letters', () => {
    expect(repairNames('טידן השתנים תלבונים')).toBe('סידן שומנים חלבונים');
    expect(repairNames('carbohvdrate choiesterol')).toBe('carbohydrate cholesterol');
  });
  it('leaves other words alone', () => {
    for (const text of ['ערכים תזונתיים', 'סימון תזונתי', 'polyunsaturated', 'protect', 'serving', 'calorie diet', 'שמן'])
      expect(repairNames(text)).toBe(text);
  });
});
