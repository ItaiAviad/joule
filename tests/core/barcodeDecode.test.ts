import { describe, expect, it } from 'vitest';
import { decodeBarcode } from '@/core/barcodeDecode';
import { findBars, type GrayImage } from '@/core/barcodeImage';
import { photo } from './barcodePhoto';

const CODE = '7290004127329';
const read = (image: GrayImage) => [0, 1, 2, 3].map((n) => decodeBarcode(image, n)).find(Boolean) ?? null;

describe('JavaScript barcode decoder', () => {
  it('reads a code at every angle', () => {
    for (const degrees of [0, 20, 45, 70, 90, 135, 180, 225, 300]) {
      expect(read(photo(CODE, { degrees })), `${degrees} degrees`).toBe(CODE);
    }
  });

  it('reads small, dark and off-center codes', () => {
    expect(read(photo(CODE, { module: 1.5, degrees: 30 }))).toBe(CODE);
    expect(read(photo(CODE, { light: 0.25, noise: 6, degrees: 60 }))).toBe(CODE);
    expect(read(photo('5449000000996', { module: 2, dx: 100, dy: -110, degrees: 15 }))).toBe('5449000000996');
  });

  it('finds where the bars are and how they are turned', () => {
    const spot = findBars(photo(CODE, { module: 2, degrees: 30, dx: 60 }))!;
    expect(Math.abs((spot.angle * 180) / Math.PI - 30)).toBeLessThan(5);
    expect(Math.abs(spot.x - 300)).toBeLessThan(90);
  });

  it('reads nothing where there is nothing', () => {
    const empty = { data: new Uint8ClampedArray(480 * 420).fill(128), width: 480, height: 420 };
    expect(findBars(empty)).toBeNull();
    expect(read(empty)).toBeNull();
  });
});
