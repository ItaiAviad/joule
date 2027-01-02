import { describe, expect, it } from 'vitest';
import { FINE_ISO, nextGain, splitGain, TARGET_LIGHT } from '@/core/exposure';

const limits = { isoMin: 50, isoMax: 2500, timeMin: 0.35 };

describe('exposure', () => {
  it('never exposes longer than one picture of 30 in a second', () => {
    for (const gain of [10, 5_000, 60_000, 200_000, 750_000, 5_000_000]) {
      const { exposureTime, iso } = splitGain(gain, limits);
      expect(exposureTime).toBeLessThanOrEqual(300);
      expect(iso).toBeGreaterThanOrEqual(50);
      expect(iso).toBeLessThanOrEqual(2500);
    }
  });
  it('keeps the gain when it splits it', () => {
    const { exposureTime, iso } = splitGain(90_000, limits);
    expect(exposureTime * iso).toBeCloseTo(90_000, -3);
  });
  it('takes the longer time first for a photo', () => {
    expect(splitGain(45_000, limits).exposureTime).toBe(100);
    expect(splitGain(45_000, limits, FINE_ISO)).toEqual({ exposureTime: 300, iso: 150 });
  });
  it('leaves a good picture alone', () => {
    expect(nextGain(50_000, TARGET_LIGHT + 10, limits)).toEqual({ gain: 50_000, short: false });
  });
  it('reaches the target from a dark and from a white picture', () => {
    // A room that needs 200 000, seen through a curve
    const look = (gain: number) => Math.min(255, TARGET_LIGHT * (gain / 200_000) ** 0.4);
    for (const start of [2_000, 750_000]) {
      let gain = start;
      for (let i = 0; i < 6; i++) gain = nextGain(gain, look(gain), limits).gain;
      expect(Math.abs(look(gain) - TARGET_LIGHT)).toBeLessThanOrEqual(18);
    }
  });
  it('says when the camera has no more light to give', () => {
    expect(nextGain(750_000, 40, limits)).toEqual({ gain: 750_000, short: true });
  });
});
