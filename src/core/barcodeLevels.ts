/** Turns the brightness along a code into paper (0) and ink (1), and compares it with a drawn code. For `barcodeFit`. */
import { COVERED, MODULES, S } from './barcodeShapes';
import { type Place, at } from './barcodePlaces';

/** Samples from 2 modules before the code to 2 modules after it */
export const BEFORE = 2 * S;
export const COUNT = MODULES * S + 2 * BEFORE;
export function samplesAt(line: Float32Array, place: Place, backwards: boolean): Float32Array {
  const out = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    const u = (i - BEFORE + 0.5) / S;
    const x = Math.min(line.length - 1.001, Math.max(0, at(place, backwards ? MODULES - u : u)));
    const x0 = Math.floor(x);
    out[i] = line[x0]! * (1 - x + x0) + line[x0 + 1]! * (x - x0);
  }
  return out;
}

/** Paper becomes 0 and ink 1, with the light as it is around each place */
export function firstLevels(y: Float32Array): Float32Array {
  const reach = 9 * S;
  const step = 2 * S;
  const dark: number[] = [];
  const light: number[] = [];
  for (let i = 0; i < COUNT + step; i += step) {
    const near = y.slice(Math.max(0, i - reach), i + reach + 1).filter((v) => v >= 0).sort();
    dark.push(near[Math.floor(near.length * 0.06)] ?? 0);
    light.push(near[Math.floor(near.length * 0.94)] ?? 0);
  }
  const widest = Math.max(...light.map((v, i) => v - dark[i]!));
  return y.map((v, i) => {
    const n = Math.floor(i / step);
    const part = i / step - n;
    const [ink, paper] = [dark, light].map((of) => of[n]! * (1 - part) + of[n + 1]! * part) as [number, number];
    return (paper - v) / Math.max(paper - ink, widest * 0.25, 1);
  });
}

/** The same for even light: the paper beside the code is known, and about 47% of every code is ink, however blurred it is */
export function evenLevels(y: Float32Array): Float32Array {
  const mean = (from: number, to: number) => {
    const seen = y.subarray(from, to).filter((v) => v >= 0);
    return seen.reduce((a, b) => a + b, 0) / Math.max(1, seen.length);
  };
  const left = mean(0, BEFORE - S);
  const right = mean(COUNT - BEFORE + S, COUNT);
  const ink = Math.max(1, ((left + right) / 2 - mean(BEFORE, COUNT - BEFORE)) / 0.47);
  return y.map((v, i) => (left + ((right - left) * i) / COUNT - v) / ink);
}

/** No code has more than 4 white modules in a row: a longer white part is a shine or a scratch. 1 there. */
export function coversIn(y: Float32Array): Uint8Array {
  const local = firstLevels(y);
  const even = evenLevels(y);
  const out = new Uint8Array(COUNT);
  let from = BEFORE;
  for (let i = BEFORE; i <= COUNT - BEFORE; i++) {
    if (i < COUNT - BEFORE && local[i]! < 0.25 && even[i]! < 0.25) continue;
    if (i - from > 5.5 * S) out.fill(1, Math.max(BEFORE, from - 2 * S), Math.min(COUNT - BEFORE, i + 2 * S));
    from = i + 1;
  }
  return out;
}
/** Covered samples become NaN and count the same for every code */
export function without(covers: Uint8Array, y: Float32Array): Float32Array {
  for (let i = 0; i < COUNT; i++) if (covers[i]) y[i] = NaN;
  return y;
}

/** The same with the light that fits the code found so far: paper and ink as straight lines over ~24 modules */
export function betterLevels(y: Float32Array, code: Float32Array): Float32Array {
  const reach = 12 * S;
  // Sums up to each sample of: count, code, light, code * code, code * light
  const sums = new Float64Array((COUNT + 1) * 5);
  for (let i = 0; i < COUNT; i++) {
    const at = i * 5;
    const v = y[i]!;
    const c = code[i]!;
    const seen = v >= 0 ? 1 : 0;
    sums[at + 5] = sums[at]! + seen;
    sums[at + 6] = sums[at + 1]! + (seen && c);
    sums[at + 7] = sums[at + 2]! + (seen && v);
    sums[at + 8] = sums[at + 3]! + (seen && c * c);
    sums[at + 9] = sums[at + 4]! + (seen && c * v);
  }
  const out = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    const from = Math.max(0, i - reach) * 5;
    const to = Math.min(COUNT, i + reach + 1) * 5;
    const n = Math.max(1, sums[to]! - sums[from]!);
    const sc = sums[to + 1]! - sums[from + 1]!;
    const sy = sums[to + 2]! - sums[from + 2]!;
    const scc = sums[to + 3]! - sums[from + 3]!;
    const scy = sums[to + 4]! - sums[from + 4]!;
    const slope = Math.min(-1, (n * scy - sc * sy) / Math.max(1e-6, n * scc - sc * sc));
    out[i] = (y[i]! - (sy - slope * sc) / n) / slope;
  }
  return out;
}

export const missOf = (y: Float32Array, from: number, want: Float32Array, weight: Float32Array = EQUAL): number => {
  let sum = 0;
  for (let i = 0; i < want.length; i++) {
    const d = (y[from + i]! - want[i]!) ** 2;
    sum += weight[from + i]! * (d < COVERED ? d : COVERED); // the same for every code where the sample is NaN
  }
  return sum;
};
const EQUAL = new Float32Array(COUNT).fill(1);

/** How much each sample counts: little where the code found does not fit well, as at the edge of a shine */
export function weightsOf(y: Float32Array, drawn: Float32Array): Float32Array {
  const sums = new Float64Array(COUNT + 1);
  const seen = new Float64Array(COUNT + 1);
  for (let i = 0; i < COUNT; i++) {
    const known = !Number.isNaN(y[i]);
    sums[i + 1] = sums[i]! + (known ? Math.min(COVERED, (y[i]! - drawn[i]!) ** 2) : 0);
    seen[i + 1] = seen[i]! + (known ? 1 : 0);
  }
  const noise = (i: number, reach: number) => {
    const [from, to] = [Math.max(0, i - reach), Math.min(COUNT, i + reach + 1)];
    return (sums[to]! - sums[from]!) / Math.max(S, seen[to]! - seen[from]!);
  };
  const all = noise(COUNT >> 1, COUNT);
  return EQUAL.map((_, i) => 1 / (Math.max(all, noise(i, 7 * S)) + 0.001));
}

/** What `miss` leaves of the light and dark in the samples: 1 when a plain grey would explain them as well */
export function restOf(y: Float32Array, miss: number): number {
  let n = 0;
  let sum = 0;
  for (const v of y) if (!Number.isNaN(v)) [n, sum] = [n + 1, sum + v];
  let all = 1e-6;
  for (const v of y) if (!Number.isNaN(v)) all += Math.min(COVERED, (v - sum / n) ** 2);
  // A place that is mostly covered explains little, however well the rest fits
  return ((miss - (COUNT - n) * COVERED) / all) * Math.sqrt(COUNT / Math.max(1, n));
}
