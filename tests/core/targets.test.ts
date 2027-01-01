import { describe, expect, it } from 'vitest';
import { archiveTargets, macroCalories, setTargetsOn, targetsOn, withTarget } from '@/core/targets';

const t = (calories: number) => ({ calories, protein: 1, carbs: 1, fat: 1 });

describe('changing one target', () => {
  const auto = { calories: 0, protein: 100, carbs: 200, fat: 50 };
  auto.calories = macroCalories(auto);

  it('calories follow the macros until they get their own number', () => {
    expect(withTarget(auto, 'protein', 150)).toEqual({ calories: 1850, protein: 150, carbs: 200, fat: 50 });
    const own = withTarget(auto, 'calories', 2000);
    expect(withTarget(own, 'fat', 60).calories).toBe(2000);
  });

  it('0 clears a nutrient target', () => {
    const set = withTarget(auto, 'sodium', 1500);
    expect(set.other).toEqual({ sodium: 1500 });
    expect(withTarget(set, 'sodium', 0).other).toEqual({});
    expect(withTarget(auto, 'fiber', 0).fiber).toBeUndefined();
  });
});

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

describe('targets of one earlier day', () => {
  const days = (past: ReturnType<typeof setTargetsOn>) =>
    ['2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10'].map((d) => targetsOn(d, t(3000), past).calories);

  it('changes only that day', () => {
    expect(days(setTargetsOn('2027-01-08', t(1), t(3000), []))).toEqual([3000, 1, 3000, 3000]);
    const past = archiveTargets('2027-01-10', t(1000), []);
    expect(days(setTargetsOn('2027-01-08', t(1), t(3000), past))).toEqual([1000, 1, 1000, 3000]);
    expect(days(setTargetsOn('2027-01-09', t(1), t(3000), past))).toEqual([1000, 1000, 1, 3000]);
  });

  it('can change again, beside another changed day', () => {
    let past = setTargetsOn('2027-01-08', t(1), t(3000), []);
    past = setTargetsOn('2027-01-09', t(2), t(3000), past);
    past = setTargetsOn('2027-01-08', t(5), t(3000), past);
    expect(days(past)).toEqual([3000, 5, 2, 3000]);
    // A change today still keeps the days before it
    expect(targetsOn('2027-01-07', t(4000), archiveTargets('2027-01-10', t(3000), past)).calories).toBe(3000);
  });
});
