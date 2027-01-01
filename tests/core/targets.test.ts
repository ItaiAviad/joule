import { describe, expect, it } from 'vitest';
import { archiveTargets, targetsOn } from '@/core/targets';

const t = (calories: number) => ({ calories, protein: 1, carbs: 1, fat: 1 });

describe('targets over time', () => {
  it('a change counts from today and leaves earlier days alone', () => {
    let past = archiveTargets('2027-01-10', t(1000), []);
    // Numbers typed in between on the same day are not kept
    past = archiveTargets('2027-01-10', t(1500), past);
    past = archiveTargets('2027-02-01', t(2000), past);
    const on = (date: string) => targetsOn(date, t(3000), past).calories;
    expect(on('2026-06-01')).toBe(1000);
    expect(on('2027-01-09')).toBe(1000);
    expect(on('2027-01-10')).toBe(2000);
    expect(on('2027-01-31')).toBe(2000);
    expect(on('2027-02-01')).toBe(3000);
    expect(on('2028-01-01')).toBe(3000);
  });
});
