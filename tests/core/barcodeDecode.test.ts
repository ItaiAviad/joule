import { describe, expect, it } from 'vitest';
import { decodeBarcode } from '@/core/barcodeDecode';
import { findBars, type GrayImage } from '@/core/barcodeImage';

const LEFT = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const PARITY = ['000000', '001011', '001101', '001110', '010011', '011001', '011100', '010101', '010110', '011010'];
const flip = (bits: string) => [...bits].map((b) => (b === '1' ? '0' : '1')).join('');

/** Bars of an EAN-13 code, one character for each module */
function bars(code: string): string {
  const d = [...code].map(Number);
  const left = d.slice(1, 7).map((n, i) =>
    PARITY[d[0]!]![i] === '0' ? LEFT[n]! : [...flip(LEFT[n]!)].reverse().join('')
  );
  return `101${left.join('')}01010${d.slice(7).map((n) => flip(LEFT[n]!)).join('')}101`;
}

/** A label with the code on a grey table, turned by `degrees` */
function photo(code: string, { degrees = 0, module = 3, light = 1, noise = 0, dx = 0, dy = 0 } = {}): GrayImage {
  const width = 480;
  const height = 420;
  const data = new Uint8ClampedArray(width * height);
  const line = bars(code);
  const angle = (degrees * Math.PI) / 180;
  let seed = 7;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (const [ox, oy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]] as const) {
        const px = x + ox - width / 2 - dx;
        const py = y + oy - height / 2 - dy;
        const u = (px * Math.cos(angle) + py * Math.sin(angle)) / module + 47.5;
        const v = (-px * Math.sin(angle) + py * Math.cos(angle)) / module;
        const onLabel = u > -10 && u < 105 && Math.abs(v) < 28;
        sum += !onLabel ? 130 : line[Math.floor(u)] === '1' && Math.abs(v) < 24 ? 25 : 235;
      }
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      data[y * width + x] = (sum / 4) * light + (seed / 0x7fffffff - 0.5) * 2 * noise;
    }
  }
  return { data, width, height };
}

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
