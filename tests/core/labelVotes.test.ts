import { describe, expect, it } from 'vitest';
import { fitDailyValue, withoutUnit } from '@/core/labelChecks';
import type { ParsedLabel } from '@/core/labelParser';
import { agreed, voteLabels } from '@/core/labelVotes';

const look = (values: ParsedLabel['values'], confidence = 1): ParsedLabel => ({ values, basis: 'per100g', confidence, matched: Object.keys(values).length });
const main = { calories: 95, protein: 11, carbs: 1.5, fat: 5 };

describe('several pictures of one label', () => {
  it('agrees only when the main values repeat and fit the energy', () => {
    expect(agreed([look(main), look({ ...main, sodium: 350 })])).toBe(true);
    expect(agreed([look(main), look({ ...main, fat: 9 })])).toBe(false);
    expect(agreed([look(main, 0.6), look(main, 0.6)])).toBe(false);
  });
  it('takes the value of most pictures and the main values from one that fits', () => {
    const result = voteLabels([look({ ...main, sodium: 350 }), look({ ...main, fat: 9, sodium: 350 }, 0.6), look({ ...main, sodium: 35 })]);
    expect(result?.values).toEqual({ ...main, sodium: 350 });
  });
  it('has no answer without a picture of a label', () => expect(voteLabels([])).toBeNull());
});

describe('amounts of a US label', () => {
  it('finds the reading that fits the daily value beside it', () => {
    expect(fitDailyValue('fat', 20, 3)).toBe(2);
    expect(fitDailyValue('sodium', 69, 16)).toBe(69); // nothing fits: leave it
    expect(fitDailyValue('carbs', 22, 8)).toBe(22);
  });
  it('drops a "g" that was read as 9', () => {
    expect(withoutUnit(12.59, 1)).toBe(12.5);
    expect(withoutUnit(39, 0)).toBe(3);
    expect(withoutUnit(24.9, 1)).toBe(24.9);
  });
});
