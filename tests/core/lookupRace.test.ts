import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { raceProducts } from '@/core/lookupRace';
import type { RetailProduct } from '@/core/retailProduct';

const GOOD = { calories: 95, protein: 11, carbs: 1.5, fat: 5 };
const answer = (source: string, per100g: RetailProduct['per100g'], ms: number): Promise<RetailProduct> =>
  new Promise((r) => setTimeout(() => r({ barcode: '1', name: 'Cottage', per100g, source }), ms));
const nothing = (ms: number) => new Promise<null>((r) => setTimeout(() => r(null), ms));
const broken = (ms: number) => new Promise<null>((_, fail) => setTimeout(() => fail(new Error('down')), ms));

async function timed(race: ReturnType<typeof raceProducts>) {
  const start = Date.now();
  const result = race.then((r) => ({ ...r, ms: Date.now() - start }));
  await vi.runAllTimersAsync();
  return result;
}

describe('lookup race', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('stops at once when nothing is missing', async () => {
    const full = { ...GOOD, fiber: 0, sodium: 350 };
    const r = await timed(raceProducts([answer('rami-levy', full, 130), answer('off', GOOD, 5000)]));
    expect(r.ms).toBe(130);
  });

  it('gives a better source only a short grace after a credible answer', async () => {
    const late = await timed(raceProducts([answer('off', GOOD, 200), answer('rami-levy', GOOD, 5000)]));
    expect(late).toMatchObject({ ms: 500, best: { product: { source: 'off' } } });
    const near = await timed(raceProducts([answer('off', GOOD, 200), answer('rami-levy', GOOD, 300)]));
    expect(near).toMatchObject({ ms: 300, best: { product: { source: 'rami-levy' } } });
  });

  it('does not wait for a slow source after a credible answer, but does without one', async () => {
    const r = await timed(raceProducts([answer('off', GOOD, 200), nothing(150)], [answer('usda', GOOD, 1000)]));
    expect(r.ms).toBe(200);
    const only = await timed(raceProducts([nothing(200)], [answer('usda', GOOD, 1000)]));
    expect(only).toMatchObject({ ms: 1000, best: { product: { source: 'usda' } } });
  });

  it('waits longer for a second opinion on a doubtful or incomplete answer', async () => {
    const bad = { calories: 95, protein: 40, carbs: 40, fat: 30 };
    const r = await timed(raceProducts([answer('off', bad, 200), answer('rami-levy', GOOD, 1500)]));
    expect(r).toMatchObject({ ms: 1500, best: { credible: true, product: { source: 'rami-levy' } } });
    const alone = await timed(raceProducts([answer('off', { calories: 95 }, 200), nothing(6000)]));
    expect(alone.ms).toBe(2200);
  });

  it('counts the sources that failed', async () => {
    expect(await timed(raceProducts([broken(100), nothing(200)]))).toMatchObject({ best: null, failed: 1, ms: 200 });
    expect(await timed(raceProducts([]))).toMatchObject({ best: null, failed: 0 });
  });
});
