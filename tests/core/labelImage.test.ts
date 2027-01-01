import { describe, expect, it } from 'vitest';
import { findTilt, flattenLight, removeLines } from '@/core/labelImage';

/** Rows of short dashes ("words") on paper, tilted by `deg` */
function page(deg: number, paper: number, ink: number) {
  const [width, height] = [300, 300];
  const data = new Uint8ClampedArray(width * height).fill(paper);
  const slope = Math.tan((deg * Math.PI) / 180);
  for (let row = 30; row < 280; row += 30)
    for (let x = 20; x < 280; x++)
      if (x % 12 < 8)
        for (let t = 0; t < 3; t++) data[Math.round(row + t + (x - 150) * slope) * width + x] = ink;
  return { data, width, height };
}

describe('label photo clean-up', () => {
  it('finds the tilt of the rows', () => {
    for (const deg of [0, 3, -5]) expect(findTilt(page(deg, 255, 0))).toBeCloseTo(deg, 0);
  });
  it('makes light text on a dark pack dark on white', () => {
    const out = flattenLight(page(0, 50, 240)).data;
    expect(out[10 * 300 + 150]).toBe(255);
    expect(out[31 * 300 + 146]).toBeLessThan(120);
  });
  it('removes a table line and keeps the words', () => {
    const img = page(0, 255, 0);
    img.data.fill(0, 50 * 300, 51 * 300);
    const out = removeLines(img).data;
    expect(out[50 * 300 + 150]).toBe(255);
    expect(out[31 * 300 + 146]).toBe(0);
  });
});
