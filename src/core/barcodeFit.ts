/**
 * Reads the bars of an EAN-13 or UPC-A code that are too blurred, dark, small or covered for a
 * decoder that looks for edges. It goes the other way round: it knows how every code looks when it
 * is blurred, and takes the one that fits the picture best among all codes with a right check digit.
 */
import type { BarsRegion, GrayImage } from './barcodeImage';

const LEFT = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const PARITY = ['000000', '001011', '001101', '001110', '010011', '011001', '011100', '010101', '010110', '011010'];
const flip = (bits: string) => [...bits].map((b) => (b === '1' ? '0' : '1')).join('');
/** Digits of the right half, then the 20 shapes of the left half: 0-9 odd, 10-19 even parity */
const RIGHT = LEFT.map(flip);
const SHAPES = [...LEFT, ...RIGHT.map((bits) => [...bits].reverse().join(''))];

const MODULES = 95;
/** Samples of one module */
const S = 3;
/** A digit has 7 modules; one window goes from the middle of a digit to the middle of the next */
const WINDOW = 7 * S;
/** A sample that is wrong by more than this is covered by something and says nothing more */
const COVERED = 0.16;

/** Places where every code has the same edge: 1 from space to bar, -1 from bar to space */
const EDGES: [number, number][] = [
  [0, 1], [1, -1], [2, 1], [46, 1], [47, -1], [48, 1], [49, -1], [93, -1], [94, 1], [95, -1],
  ...[3, 10, 17, 24, 31, 38, 45].map((u): [number, number] => [u, -1]),
  ...[50, 57, 64, 71, 78, 85, 92].map((u): [number, number] => [u, 1]),
];

/** Blur as the share of light that comes from each place around a sample, in samples */
type Kernel = Float64Array;
const REACH = Math.floor(3.5 * S);
const kernelOf = (weight: (modules: number) => number): Kernel => {
  const k = Float64Array.from({ length: 2 * REACH + 1 }, (_, i) => weight((i - REACH) / S));
  const sum = k.reduce((a, b) => a + b, 0);
  return k.map((v) => v / sum);
};
const KERNELS: Kernel[] = [
  ...[0.3, 0.6, 0.9, 1.2, 1.5, 1.8].map((sigma) => kernelOf((d) => Math.exp(-0.5 * (d / sigma) ** 2))),
  // A hand that moves smears the bars evenly over a distance
  ...[2.2, 3.2, 4.4, 5.8].map((length) => kernelOf((d) => Math.min(1, Math.max(0, (length / 2 - Math.abs(d)) * S + 0.5)))),
];

/** How dark the samples from..to of these modules are after the blur; white around them */
function blurred(bits: string, from: number, to: number, kernel: Kernel): Float32Array {
  const out = new Float32Array(to - from);
  for (let i = from; i < to; i++) {
    let sum = 0;
    for (let k = -REACH; k <= REACH; k++) if (bits[Math.floor((i + k) / S)] === '1') sum += kernel[k + REACH]!;
    out[i - from] = sum;
  }
  return out;
}

interface Templates {
  start: Float32Array[];
  left: Float32Array[][];
  beforeMiddle: Float32Array[];
  afterMiddle: Float32Array[];
  right: Float32Array[][];
  end: Float32Array[];
}
const HALF = Math.floor(3.5 * S);
const QUIET = '0000';
const known = new Map<Kernel, Templates>();
function templatesOf(kernel: Kernel): Templates {
  let t = known.get(kernel);
  if (!t) {
    const pairs = (shapes: string[]) => shapes.map((a) => shapes.map((b) => blurred(a + b, HALF, HALF + WINDOW, kernel)));
    t = {
      start: SHAPES.map((d) => blurred(`${QUIET}101${d}`, 2 * S, 7 * S + HALF, kernel)),
      left: pairs(SHAPES),
      beforeMiddle: SHAPES.map((d) => blurred(`${d}01010`, HALF, 7 * S + HALF - S, kernel)),
      afterMiddle: RIGHT.map((d) => blurred(`01010${d}`, HALF - S, 5 * S + HALF, kernel)),
      right: pairs(RIGHT),
      end: RIGHT.map((d) => blurred(`${d}101${QUIET}`, HALF, 12 * S, kernel)),
    };
    known.set(kernel, t);
  }
  return t;
}

/** Brightness along a line across the bars, `across` pixels from the center of the region */
function lineOf({ data, width, height }: GrayImage, { x, y, angle }: BarsRegion, across: number, length: number): Float32Array {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const out = new Float32Array(length).fill(-1);
  for (let i = 0; i < length; i++) {
    const px = x + (i - length / 2) * cos - across * sin;
    const py = y + (i - length / 2) * sin + across * cos;
    const x0 = Math.floor(px);
    const y0 = Math.floor(py);
    if (x0 < 0 || y0 < 0 || x0 >= width - 1 || y0 >= height - 1) continue;
    const fx = px - x0;
    const fy = py - y0;
    const at = y0 * width + x0;
    out[i] = (data[at]! * (1 - fx) + data[at + 1]! * fx) * (1 - fy) + (data[at + width]! * (1 - fx) + data[at + width + 1]! * fx) * fy;
  }
  return out;
}

const edgesIn = (line: Float32Array): number => {
  let sum = 0;
  for (let i = 2; i < line.length; i++) if (line[i]! >= 0 && line[i - 2]! >= 0) sum += (line[i]! - line[i - 2]!) ** 2;
  return sum;
};
/** 1 when two lines have the same edges in the same places, 0 when they have nothing in common */
function likeness(a: Float32Array, b: Float32Array): number {
  let ab = 0, aa = 1e-9, bb = 1e-9;
  for (let i = 3; i < a.length; i++) {
    const da = a[i]! - a[i - 3]!;
    const db = b[i]! - b[i - 3]!;
    ab += da * db;
    aa += da * da;
    bb += db * db;
  }
  return ab / Math.sqrt(aa * bb);
}
const meanOf = (lines: Float32Array[]): Float32Array => {
  const out = new Float32Array(lines[0]!.length);
  for (let i = 0; i < out.length; i++) for (const line of lines) out[i]! += line[i]! / lines.length;
  return out;
};

/** The lines that cross the bars: from the middle outwards, as long as they show the same picture */
function linesThrough(image: GrayImage, bars: BarsRegion, length: number): Float32Array[] {
  const group = (n: number) => [-3, 0, 3].map((d) => lineOf(image, bars, n * 9 + d, length));
  const lines = group(0);
  const middle = meanOf(lines);
  for (const side of [-1, 1]) {
    for (let n = 1; n <= 9; n++) {
      const more = group(side * n);
      if (likeness(meanOf(more), middle) < 0.45) break;
      lines.push(...more);
    }
  }
  return lines;
}

/** Moves to the middle of the height of the bars: the region is only as exact as a block of the picture */
function toMiddle(image: GrayImage, bars: BarsRegion): BarsRegion {
  const offsets = Array.from({ length: 27 }, (_, i) => (i - 13) * 10);
  const power = offsets.map((a) => edgesIn(meanOf([-4, 0, 4].map((d) => lineOf(image, bars, a + d, 400)))));
  const most = Math.max(...power);
  let from = power.indexOf(most);
  let to = from;
  while (from > 0 && power[from - 1]! > most * 0.35) from--;
  while (to < power.length - 1 && power[to + 1]! > most * 0.35) to++;
  const across = (offsets[from]! + offsets[to]!) / 2;
  return { ...bars, x: bars.x - across * Math.sin(bars.angle), y: bars.y + across * Math.cos(bars.angle) };
}

/** The direction in which the bars of many lines lie exactly above each other */
function turnExactly(image: GrayImage, bars: BarsRegion, length: number): BarsRegion {
  let best = bars;
  let most = -1;
  for (const step of [1.5, 0.5]) {
    const around = best;
    for (let n = -3; n <= 3; n++) {
      const turned = { ...around, angle: around.angle + (n * step * Math.PI) / 180 };
      const sharp = edgesIn(meanOf([-28, -21, -14, -7, 0, 7, 14, 21, 28].map((a) => lineOf(image, turned, a, length))));
      if (sharp > most) [most, best] = [sharp, turned];
    }
  }
  return best;
}

interface Place {
  start: number;
  size: number;
  /** How much wider the modules are at one end than at the other: the pack is seen from the side */
  lean: number;
  /** How much narrower the modules are at both ends than in the middle: a can or a bottle */
  bulge: number;
  score: number;
}
const at = ({ start, size, lean, bulge }: Place, u: number): number => {
  const t = u / MODULES;
  return start + size * (t + t * (1 - t) * (lean + bulge * (2 * t - 1)));
};

const SHAPES_OF_PACKS = [[0, 0], [-0.14, 0], [-0.07, 0], [0.07, 0], [0.14, 0], [0, 0.2], [0, 0.4], [0, 0.7]] as const;

/** The edges of a line, each about -1 to 1: the same in the light and in the shadow */
function evenEdges(line: Float32Array, sum: Float64Array, module: number): Float32Array {
  const n = line.length;
  const step = new Float32Array(n);
  const power = new Float64Array(n + 1);
  const half = Math.max(1, Math.round(module * 0.75));
  for (let i = 0; i < n; i++) {
    if (i >= half && i + half <= n) step[i] = (2 * sum[i]! - sum[i - half]! - sum[i + half]!) / half;
    power[i + 1] = power[i]! + step[i]! ** 2;
  }
  const reach = Math.round(module * 12);
  const least = 0.5 * Math.sqrt(power[n]! / n);
  for (let i = 0; i < n; i++) {
    const from = Math.max(0, i - reach);
    const to = Math.min(n, i + reach);
    const usual = Math.sqrt((power[to]! - power[from]!) / (to - from));
    step[i] = Math.max(-1, Math.min(1, step[i]! / (1.2 * Math.max(usual, least, 1e-3))));
  }
  return step;
}

/** How many of the edges that all codes share are there, less what stands on the paper on both sides */
function scoreOf(edges: Float32Array, p: Place): number {
  const value = (x: number): number => {
    const x0 = Math.floor(x);
    return x0 < 0 || x0 + 1 >= edges.length ? 0 : edges[x0]! * (1 - x + x0) + edges[x0 + 1]! * (x - x0);
  };
  let score = 0;
  for (const [u, sign] of EDGES) score += sign * value(at(p, u));
  const module = p.size / MODULES;
  for (let quiet = 1.5; quiet < 7; quiet++) {
    score -= 0.7 * (Math.abs(value(p.start - quiet * module)) + Math.abs(value(p.start + p.size + quiet * module)));
  }
  return score;
}

/** Small moves of the place as long as they make `worth` larger */
function settle(place: Place, worth: (p: Place) => number, moves: number[]): Place {
  let best = place;
  let most = worth(place);
  const module = place.size / MODULES;
  for (const move of moves) {
    for (let again = 0; again < 3; again++) {
      const before = most;
      for (const [start, size, lean, bulge] of [[1, 0, 0, 0], [0, 2, 0, 0], [-1, 2, 0, 0], [0, 0, 0.04, 0], [0, 0, 0, 0.15]] as const) {
        for (const sign of [move, -move]) {
          const p = { ...best, start: best.start + sign * start * module, size: best.size + sign * size * module, lean: best.lean + sign * lean, bulge: Math.max(0, best.bulge + sign * bulge) };
          const now = worth(p);
          if (now > most) [most, best] = [now, p];
        }
      }
      if (most === before) break;
    }
  }
  return { ...best, score: most };
}

const apart = (a: Place, b: Place) => Math.abs(a.start - b.start) + Math.abs(a.start + a.size - b.start - b.size) > (a.size / MODULES) * 2;

/** Sums up to each sample, for means of any part at once */
function sumsOf(line: Float32Array): Float64Array {
  const sum = new Float64Array(line.length + 1);
  for (let i = 0; i < line.length; i++) sum[i + 1] = sum[i]! + Math.max(0, line[i]!);
  return sum;
}

/** Grey parts of a code's shape between paper on both sides: what is left of the bars after a strong blur */
function findGreyPlaces(line: Float32Array, sum: Float64Array, center: number, count: number): Place[] {
  const n = line.length;
  const squares = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) squares[i + 1] = squares[i]! + Math.max(0, line[i]!) ** 2;
  const mean = (from: number, to: number) => (sum[to]! - sum[from]!) / (to - from);
  const found: Place[] = [];
  for (let module = 1.5; module < 13; module *= 1.03) {
    const size = Math.round(module * MODULES);
    const near = Math.max(1, Math.round(module));
    const quiet = Math.round(module * 6);
    let best: Place | null = null;
    for (let start = Math.max(quiet, Math.floor(center - size * 0.9)); start <= Math.min(n - size - quiet - 1, center - size * 0.1); start += Math.max(1, Math.round(module / 3))) {
      const end = start + size;
      const [a, b] = [start - quiet, start - near];
      const [c, d] = [end + near, end + quiet];
      const [left, right] = [mean(a, b), mean(c, d)];
      const contrast = (left + right) / 2 - mean(start, end);
      if (contrast < 4) continue;
      const rough = (squares[b]! - squares[a]!) / (b - a) - left ** 2 + (squares[d]! - squares[c]!) / (d - c) - right ** 2;
      let least = Math.min(left - mean(start, start + quiet), right - mean(end - quiet, end));
      for (let k = 1; k < 7; k++) {
        const from = start + Math.round((k * size) / 8);
        least = Math.min(least, left + ((right - left) * k) / 8 - mean(from, from + Math.round(size / 8)));
      }
      const score = least / contrast - (3 * rough) / contrast ** 2;
      if (score > (best?.score ?? 0.2)) best = { start, size, lean: 0, bulge: 0, score };
    }
    if (best) found.push(best);
  }
  found.sort((p, q) => q.score - p.score);
  const chosen: Place[] = [];
  for (const p of found) {
    if (chosen.every((o) => apart(o, p))) chosen.push(p);
    if (chosen.length === count) break;
  }
  return chosen;
}

/** Where a code can lie in the line, the likely places first */
function findPlaces(line: Float32Array, sum: Float64Array, center: number, count: number): Place[] {
  const n = line.length;
  const found: Place[] = [];
  for (let module = 1.2; module < 13; module *= 1.025) {
    const size = module * MODULES;
    if (size > n * 0.96) break;
    const edges = evenEdges(line, sum, module);
    const first = Math.max(0, Math.floor(center - size * 0.9));
    const last = Math.min(n - size - 1, center - size * 0.1);
    for (const [lean, bulge] of SHAPES_OF_PACKS) {
      const places = EDGES.map(([u]) => at({ start: 0, size, lean, bulge, score: 0 }, u));
      let most = 6;
      let best = -1;
      for (let start = first; start <= last; start += Math.max(0.5, module / 4)) {
        let score = 0;
        for (let e = 0; e < EDGES.length; e++) score += EDGES[e]![1] * edges[Math.round(start + places[e]!)]!;
        if (score > most) [most, best] = [score, start];
      }
      if (best >= 0) found.push({ start: best, size, lean, bulge, score: scoreOf(edges, { start: best, size, lean, bulge, score: 0 }) });
    }
  }
  found.sort((a, b) => b.score - a.score);
  const chosen: Place[] = [];
  for (const p of found.slice(0, 60)) {
    if (!chosen.every((o) => apart(o, p))) continue;
    const edges = evenEdges(line, sum, p.size / MODULES);
    const settled = settle(p, (q) => scoreOf(edges, q), [0.5, 0.25, 0.12]);
    if (chosen.every((o) => apart(o, settled))) chosen.push(settled);
    if (chosen.length === count) break;
  }
  return chosen;
}

/** Samples from 2 modules before the code to 2 modules after it */
const BEFORE = 2 * S;
const COUNT = MODULES * S + 2 * BEFORE;
function samplesAt(line: Float32Array, place: Place, backwards: boolean): Float32Array {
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
function firstLevels(y: Float32Array): Float32Array {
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
function evenLevels(y: Float32Array): Float32Array {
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
function coversIn(y: Float32Array): Uint8Array {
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
function without(covers: Uint8Array, y: Float32Array): Float32Array {
  for (let i = 0; i < COUNT; i++) if (covers[i]) y[i] = NaN;
  return y;
}

/** The same with the light that fits the code found so far: paper and ink as straight lines over ~24 modules */
function betterLevels(y: Float32Array, code: Float32Array): Float32Array {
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

const missOf = (y: Float32Array, from: number, want: Float32Array, weight: Float32Array = EQUAL): number => {
  let sum = 0;
  for (let i = 0; i < want.length; i++) {
    const d = (y[from + i]! - want[i]!) ** 2;
    sum += weight[from + i]! * (d < COVERED ? d : COVERED); // the same for every code where the sample is NaN
  }
  return sum;
};
const EQUAL = new Float32Array(COUNT).fill(1);

/** How much each sample counts: little where the code found does not fit well, as at the edge of a shine */
function weightsOf(y: Float32Array, drawn: Float32Array): Float32Array {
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

/** How badly each digit, beside each neighbor, fits its place: one list, in the order of the constants below */
type Costs = Float64Array;
const LEFT_AT = 20;
const BEFORE_AT = LEFT_AT + 5 * 400;
const AFTER_AT = BEFORE_AT + 20;
const RIGHT_AT = AFTER_AT + 10;
const END_AT = RIGHT_AT + 5 * 100;

const digitAt = (n: number) => BEFORE + (3 + 7 * n + (n >= 6 ? 5 : 0)) * S;
function costsOf(y: Float32Array, kernel: Kernel, weight?: Float32Array): Costs {
  const t = templatesOf(kernel);
  const out = new Float64Array(END_AT + 10);
  let n = 0;
  const add = (from: number, windows: Float32Array[]) => {
    for (const w of windows) out[n++] = missOf(y, from, w, weight);
  };
  add(0, t.start);
  for (let d = 0; d < 5; d++) for (const row of t.left) add(digitAt(d) + HALF, row);
  add(digitAt(5) + HALF, t.beforeMiddle);
  add(digitAt(6) - 5 * S + HALF - S, t.afterMiddle);
  for (let d = 6; d < 11; d++) for (const row of t.right) add(digitAt(d) + HALF, row);
  add(digitAt(11) + HALF, t.end);
  return out;
}

/** The least error that any digits leave here, without a look at the check digit: a fast first test of a place */
function leastMiss(costs: Costs): number {
  let miss = costs.slice(0, 20);
  const through = (from: number, count: number) => {
    const next = new Float64Array(count).fill(Infinity);
    for (let a = 0; a < count; a++) for (let d = 0; d < count; d++) next[d] = Math.min(next[d]!, miss[a]! + costs[from + a * count + d]!);
    miss = next;
  };
  for (let n = 0; n < 5; n++) through(LEFT_AT + n * 400, 20);
  const half = Math.min(...miss.map((v, d) => v + costs[BEFORE_AT + d]!));
  miss = costs.slice(AFTER_AT, RIGHT_AT).map((v) => v + half);
  for (let n = 0; n < 5; n++) through(RIGHT_AT + n * 100, 10);
  return Math.min(...miss.map((v, d) => v + costs[END_AT + d]!));
}

/** The best two codes with a right check digit. Digits depend on their neighbors only, so 11 small steps see all of them. */
function bestCode(costs: Costs): { code: string; miss: number; margin: number } {
  // For each digit and check sum so far: the two best ways to get there
  const STATES = 200;
  let best = Infinity;
  let second = Infinity;
  let code = '';
  for (let first = 0; first < 10; first++) {
    const shape = (n: number, d: number) => (PARITY[first]![n] === '1' ? d + 10 : d);
    let miss = new Float64Array(STATES).fill(Infinity);
    const cameFrom: Int16Array[] = [];
    for (let d = 0; d < 10; d++) miss[(d * 10 + ((first + 3 * d) % 10)) * 2] = costs[shape(0, d)]!;
    for (let n = 1; n < 12; n++) {
      const next = new Float64Array(STATES).fill(Infinity);
      const back = new Int16Array(STATES);
      const weight = n % 2 ? 1 : 3;
      for (let a = 0; a < 10; a++) {
        for (let d = 0; d < 10; d++) {
          const cost =
            n < 6
              ? costs[LEFT_AT + (n - 1) * 400 + shape(n - 1, a) * 20 + shape(n, d)]!
              : n === 6
                ? costs[BEFORE_AT + shape(5, a)]! + costs[AFTER_AT + d]!
                : costs[RIGHT_AT + (n - 7) * 100 + a * 10 + d]!;
          for (let check = 0; check < 10; check++) {
            const to = (d * 10 + ((check + weight * d) % 10)) * 2;
            for (let way = 0; way < 2; way++) {
              const from = (a * 10 + check) * 2 + way;
              const now = miss[from]! + cost;
              if (now < next[to]!) {
                next[to + 1] = next[to]!;
                back[to + 1] = back[to]!;
                next[to] = now;
                back[to] = from;
              } else if (now < next[to + 1]!) {
                next[to + 1] = now;
                back[to + 1] = from;
              }
            }
          }
        }
      }
      miss = next;
      cameFrom.push(back);
    }
    for (let d = 0; d < 10; d++) {
      for (let way = 0; way < 2; way++) {
        const now = miss[d * 20 + way]! + costs[END_AT + d]!;
        if (now < best) {
          second = best;
          best = now;
          let state = d * 20 + way;
          code = String(d);
          for (let n = cameFrom.length - 1; n >= 0; n--) {
            state = cameFrom[n]![state]!;
            code = Math.floor(state / 20) + code;
          }
          code = first + code;
        } else if (now < second) second = now;
      }
    }
  }
  return { code, miss: best, margin: second - best };
}

const barsOf = (code: string): string =>
  `101${[...code.slice(1, 7)].map((d, n) => SHAPES[Number(d) + (PARITY[Number(code[0])]![n] === '1' ? 10 : 0)]).join('')}01010${[...code.slice(7)].map((d) => RIGHT[Number(d)]).join('')}101`;

/** From here on a code is right: in hard pictures and in pictures without a code, wrong ones stayed below 45 */
const SURE = 55;
/** Pictures of one scan can share an error, for example the same blur: their sum must be surer. Wrong ones stayed below 145 */
const SURE_TOGETHER = 170;

interface Evidence {
  code: string;
  /** How much better it fits than every other code, in units of the noise */
  trust: number;
  /** From more than one picture */
  together?: boolean;
  /** In units of the noise, so that pictures can be added up */
  costs: Costs;
  /** The part of the light and dark in the picture that this code does not explain, 0 to 1 */
  rest: number;
}

/** What `miss` leaves of the light and dark in the samples: 1 when a plain grey would explain them as well */
function restOf(y: Float32Array, miss: number): number {
  let n = 0;
  let sum = 0;
  for (const v of y) if (!Number.isNaN(v)) [n, sum] = [n + 1, sum + v];
  let all = 1e-6;
  for (const v of y) if (!Number.isNaN(v)) all += Math.min(COVERED, (v - sum / n) ** 2);
  // A place that is mostly covered explains little, however well the rest fits
  return ((miss - (COUNT - n) * COVERED) / all) * Math.sqrt(COUNT / Math.max(1, n));
}

const HYPOTHESES = 3;

/** What one picture can say, the most likely first */
function evidenceIn(image: GrayImage, bars: BarsRegion): Evidence[] {
  const length = Math.round(Math.min(Math.hypot(image.width, image.height), 1600));
  const turned = turnExactly(image, toMiddle(image, bars), length);
  const line = meanOf(linesThrough(image, turned, length));
  const sum = sumsOf(line);
  const look = (place: Place, backwards: boolean) => {
    const seen = samplesAt(line, place, backwards);
    const y = without(coversIn(seen), seen);
    const even = evenLevels(y);
    return ([[firstLevels(y), 1], [even, 3], [even, 8]] as const).map(([level, k]) => {
      const costs = costsOf(level, KERNELS[k]!);
      return { place, backwards, costs, rest: restOf(level, leastMiss(costs)) };
    });
  };
  const tries = [...findPlaces(line, sum, length / 2, 6), ...findGreyPlaces(line, sum, length / 2, 6)].flatMap((place) => [...look(place, false), ...look(place, true)]);
  tries.sort((a, b) => a.rest - b.rest);
  const found: Evidence[] = [];
  for (const { place, backwards, costs } of tries.slice(0, 5)) {
    const now = refine(line, place, backwards, bestCode(costs).code);
    if (now.trust > SURE) return [now];
    if (!found.some((o) => o.code === now.code)) found.push(now);
  }
  return found.sort((a, b) => a.rest - b.rest).slice(0, HYPOTHESES);
}

/** Draws the code that was found, corrects light, blur and place with it, and reads again */
function refine(line: Float32Array, from: Place, backwards: boolean, first: string): Evidence {
  let place = from;
  let code = first;
  let costs: Costs = new Float64Array();
  let found = { code, miss: Infinity, margin: 0 };
  let rest = 1;
  for (let round = 0; round < 4; round++) {
    const bits = `00${barsOf(code)}00`;
    const drawn = KERNELS.map((kernel) => blurred(bits, 0, COUNT, kernel));
    const covers = coversIn(samplesAt(line, place, backwards));
    const samples = (p: Place) => without(covers, samplesAt(line, p, backwards));
    const miss = (p: Place, k: number): number => missOf(betterLevels(samples(p), drawn[k]!), 0, drawn[k]!);
    const bestBlur = () => KERNELS.reduce((a, _, k) => (miss(place, k) < miss(place, a) ? k : a), 0);
    const k = bestBlur();
    place = settle(place, (p) => -miss(p, k), [0.4, 0.15]);
    const sharp = bestBlur();
    const level = betterLevels(samples(place), drawn[sharp]!);
    rest = restOf(level, missOf(level, 0, drawn[sharp]!));
    costs = costsOf(level, KERNELS[sharp]!, weightsOf(level, drawn[sharp]!));
    found = bestCode(costs);
    if (found.code === code) break;
    code = found.code;
  }
  return { code: found.code, trust: found.margin, costs, rest };
}

/** An older picture counts less: the user can move on to another pack */
const KEEP = 0.8;

/** Even stripes, as on a shirt, look like a code of equal digits */
const isStripes = (code: string) => new Set(code).size < 4;

/**
 * Adds up what the pictures of one scan say: a shine or a shake hides other digits in each of them.
 * Each call takes the next picture and returns the code as soon as it is sure.
 */
export function createFitter(): (image: GrayImage, bars: BarsRegion) => string | null {
  let past: Evidence[] = [];
  return (image, bars) => {
    const now = evidenceIn(image, bars);
    const sums = past.flatMap((a) =>
      now.map((b): Evidence => {
        const costs = a.costs.map((c, i) => c * KEEP + b.costs[i]!);
        const { code, margin } = bestCode(costs);
        return { code, trust: margin, costs, rest: (a.rest + b.rest) / 2, together: true };
      })
    );
    const older = past.map((e) => ({ ...e, costs: e.costs.map((c) => c * KEEP), trust: e.trust * KEEP, together: true }));
    const all = [...sums, ...now, ...older].sort((a, b) => b.trust - a.trust);
    past = [...all.slice(0, HYPOTHESES), ...now.filter((e) => all.indexOf(e) >= HYPOTHESES).slice(0, 2)];
    const sure = all.find((e) => e.trust > (e.together ? SURE_TOGETHER : SURE));
    return sure && !isStripes(sure.code) ? sure.code : null;
  };
}
