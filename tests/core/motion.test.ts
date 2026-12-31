import { describe, expect, it } from 'vitest';
import { flingExit, smoothVelocity } from '@/core/motion';

const startSpeed = (distance: number, velocity: number) => {
  const { ms, easing } = flingExit(distance, velocity);
  const [x1, y1] = easing.match(/[\d.]+/g)!.map(Number);
  return ((y1! / x1!) * distance) / ms;
};

describe('flingExit', () => {
  it('starts at the release velocity', () => {
    for (const [d, v] of [[600, 0.8], [500, 2], [400, 4], [300, 5]] as const) {
      expect(startSpeed(d, v)).toBeCloseTo(v, 1);
    }
  });

  it('keeps the duration within bounds, also for a slow or upward release', () => {
    for (const v of [-1, 0, 0.1, 3, 50]) {
      const { ms } = flingExit(500, v);
      expect(ms).toBeGreaterThanOrEqual(130);
      expect(ms).toBeLessThanOrEqual(300);
    }
  });

  it('smooths single-sample velocity spikes', () => {
    expect(smoothVelocity(0, 16, 8)).toBe(2);
    expect(smoothVelocity(2, 0, 8)).toBeCloseTo(0.8);
  });
});
