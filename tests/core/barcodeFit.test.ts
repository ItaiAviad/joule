import { describe, expect, it } from 'vitest';
import { createFitter } from '@/core/barcodeFit';
import { findBars, type GrayImage } from '@/core/barcodeImage';
import { photo } from './barcodePhoto';

const CODE = '7290004127329';
const scan = (pictures: GrayImage[]): string | null => {
  const fit = createFitter();
  for (const picture of pictures) {
    const bars = findBars(picture);
    const code = bars && fit(picture, bars);
    if (code) return code;
  }
  return null;
};

describe('decoder for hard barcodes', () => {
  it('reads bars that melt into each other', () => {
    expect(scan([photo(CODE, { blur: 3, degrees: 8, noise: 4 })])).toBe(CODE);
    expect(scan([photo('0012345678905', { blur: 2.5, degrees: -20, noise: 4 })])).toBe('0012345678905');
  });

  it('reads a code upside down and in the dark', () => {
    expect(scan([photo(CODE, { degrees: 187 })])).toBe(CODE);
    expect(scan([photo(CODE, { light: 0.08, noise: 12 })])).toBe(CODE);
  });

  it('puts pictures together when a shine hides digits in each', () => {
    const left = photo(CODE, { shine: [12, 30], noise: 3, dx: 8 });
    const right = photo(CODE, { shine: [60, 80], noise: 3, degrees: 3 });
    expect(scan([left, left])).toBeNull();
    expect(scan([left, right, left, right])).toBe(CODE);
  });

  it('says nothing about things that are no code', () => {
    const stripes = { data: new Uint8ClampedArray(480 * 420).map((_, i) => (((i % 480) >> 3) % 7 < 3 ? 30 : 220)), width: 480, height: 420 };
    expect(scan([stripes, stripes, stripes])).toBeNull();
  });
});
