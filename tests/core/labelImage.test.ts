import { describe, expect, it } from 'vitest';
import { findRows, flattenLight, removeLines, unbend } from '@/core/labelImage';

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
    for (const deg of [0, 3, -5]) expect(findRows(page(deg, 255, 0)).tilt).toBeCloseTo(deg, 0);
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
  it('keeps dark text dark on a light panel in front of a dark room', () => {
    const img = page(0, 250, 20);
    for (let y = 0; y < 300; y++) for (let x = 0; x < 300; x++) if (x < 60 || y < 60) img.data[y * 300 + x] = 30;
    expect(flattenLight(img).lightText).toBe(false);
    expect(flattenLight(page(0, 30, 240)).lightText).toBe(true);
  });
  it('removes a line that runs in steps, and keeps a thick stroke of a large digit', () => {
    const img = page(0, 255, 0);
    for (let x = 0; x < 300; x++) img.data[(48 + Math.floor(x / 30)) * 300 + x] = 0; // thin and slanted
    for (let y = 70; y < 110; y++) img.data.fill(0, y * 300 + 290, y * 300 + 299); // 40 high, 9 wide
    const out = removeLines(img).data;
    for (const x of [5, 100, 295]) expect(out[(48 + Math.floor(x / 30)) * 300 + x]).toBe(255);
    expect(out[90 * 300 + 294]).toBe(0);
  });
  it('finds and straightens rows that curve around a pack', () => {
    const flat = page(0, 255, 0);
    const round = unbend(flat, -0.03);
    const { bend } = findRows(round);
    expect(bend).toBeCloseTo(0.03, 2);
    expect(findRows(unbend(round, bend)).bend).toBeCloseTo(0, 2);
    expect(findRows(flat)).toEqual({ tilt: 0, bend: 0 });
  });
});
