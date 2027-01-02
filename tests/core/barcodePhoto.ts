import type { GrayImage } from '@/core/barcodeImage';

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

/** A label with the code on a grey table, turned by `degrees`. `blur` is in modules, `shine` hides modules from..to */
export function photo(code: string, { degrees = 0, module = 3, light = 1, noise = 0, dx = 0, dy = 0, blur = 0, shine = [0, 0] } = {}): GrayImage {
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
        if (!onLabel) sum += 130;
        else if (Math.abs(v) >= 24) sum += 235;
        else if (u > shine[0]! && u < shine[1]!) sum += 255;
        else {
          // Nine places across the blur: even smear, as from a hand that moves
          for (let n = -4; n <= 4; n++) sum += (line[Math.floor(u + (n * blur) / 9)] === '1' ? 25 : 235) / 9;
        }
      }
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      data[y * width + x] = (sum / 4) * light + (seed / 0x7fffffff - 0.5) * 2 * noise;
    }
  }
  return { data, width, height };
}
