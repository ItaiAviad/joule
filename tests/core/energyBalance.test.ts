import { describe, expect, it } from 'vitest';
import { followEnergy, kcalPerKgOf } from '@/core/energyBalance';
import { computeFormulaTdee, computeSmartTdee } from '@/core/tdee';
import type { UserProfile } from '@/types/biometric';
import { simulatedPerson, TODAY, type Life } from './simulatedPerson';

const formula = (p: UserProfile, kg: number) => computeFormulaTdee(p, kg)!.total;
/** Logs and weigh-ins as people really keep them */
const MESSY: Partial<Life> = { noLog: 0.12, halfLog: 0.1, noWeigh: 0.25 };

/** Average error in kcal of 60 people, of the measurement and of the formula alone */
function errors(days: number, life: Partial<Life>) {
  let measured = 0;
  let alone = 0;
  let inside = 0;
  const people = 60;
  for (let i = 0; i < people; i++) {
    const s = simulatedPerson(formula, { days, seed: 100 + i, ...life });
    const smart = computeSmartTdee(s.profile, s.weights, s.logs, TODAY)!;
    const miss = Math.abs(smart.tdee - s.truth);
    measured += miss / people;
    alone += Math.abs(smart.formula.total - s.truth) / people;
    if (miss < 1.28 * smart.adaptive.errorKcal!) inside += 1 / people;
  }
  return { measured, alone, inside };
}

describe('expenditure of simulated people', () => {
  it.each([
    ['careful', {}, 125, 85],
    ['messy', MESSY, 160, 90],
    ['messy, in a diet', { ...MESSY, delta: -500 }, 160, 105],
    ['a third of the log and half of the weigh-ins missing', { noLog: 0.35, halfLog: 0.15, noWeigh: 0.6 }, 160, 115],
    ['water of a monthly cycle', { ...MESSY, cycle: true }, 185, 100],
  ])('%s', (_, life, month, twoMonths) => {
    const four = errors(28, life);
    const eight = errors(60, life);
    expect(four.measured).toBeLessThan(month);
    expect(eight.measured).toBeLessThan(twoMonths);
    expect(eight.measured).toBeLessThan(eight.alone / 2);
    // The shown error is honest: 8 of 10 people are inside 1.28 of it
    expect(eight.inside).toBeGreaterThan(0.72);
  });

  it('finds people far from the formula, and logs that miss 4 of 10 calories', () => {
    for (const life of [{ ...MESSY, formulaMiss: 700 }, { ...MESSY, formulaMiss: -700 }, { ...MESSY, honesty: 0.6 }]) {
      expect(errors(28, life).measured).toBeLessThan(275);
      expect(errors(60, life).measured).toBeLessThan(140);
    }
  });

  it('finds a change of the expenditure, and forgets a new scale and swelling', () => {
    expect(errors(90, { ...MESSY, change: -300 }).measured).toBeLessThan(130);
    expect(errors(60, { ...MESSY, newScale: 20 }).measured).toBeLessThan(165);
    expect(errors(60, { ...MESSY, swelling: 2 }).measured).toBeLessThan(130);
  });
});

describe('followEnergy', () => {
  it('only gets less sure while nothing is logged', () => {
    const { states } = followEnergy({
      weights: new Map([['2026-01-01', 80]]), food: new Map(), from: '2026-01-01', to: '2026-02-01',
      priorKcal: 2500, priorError: 300, kcalPerKg: 8000,
    });
    expect(states).toHaveLength(32);
    expect(states[31]!.kcal).toBe(2500);
    expect(states[31]!.tissueKg).toBeCloseTo(80, 5);
    expect(states[31]!.tissueError).toBeGreaterThan(states[1]!.tissueError);
  });

  it('gives a kg less energy in lean people and more with much protein', () => {
    expect(kcalPerKgOf(8, 1)).toBeLessThan(kcalPerKgOf(25, 1));
    expect(kcalPerKgOf(15, 0.8)).toBeLessThan(kcalPerKgOf(15, 1.8));
    expect(kcalPerKgOf(20, 1.6)).toBeGreaterThan(7000);
    expect(kcalPerKgOf(20, 1.6)).toBeLessThan(9000);
  });
});
