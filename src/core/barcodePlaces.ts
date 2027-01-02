/** Finds the line across the bars of a picture, and where on it a code can start and end. For `barcodeFit`. */
import type { BarsRegion, GrayImage } from './barcodeImage';
import { EDGES, MODULES } from './barcodeShapes';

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
export const meanOf = (lines: Float32Array[]): Float32Array => {
  const out = new Float32Array(lines[0]!.length);
  for (let i = 0; i < out.length; i++) for (const line of lines) out[i]! += line[i]! / lines.length;
  return out;
};

/** The lines that cross the bars: from the middle outwards, as long as they show the same picture */
export function linesThrough(image: GrayImage, bars: BarsRegion, length: number): Float32Array[] {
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
export function toMiddle(image: GrayImage, bars: BarsRegion): BarsRegion {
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
export function turnExactly(image: GrayImage, bars: BarsRegion, length: number): BarsRegion {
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

export interface Place {
  start: number;
  size: number;
  /** How much wider the modules are at one end than at the other: the pack is seen from the side */
  lean: number;
  /** How much narrower the modules are at both ends than in the middle: a can or a bottle */
  bulge: number;
  score: number;
}
export const at = ({ start, size, lean, bulge }: Place, u: number): number => {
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
export function settle(place: Place, worth: (p: Place) => number, moves: number[]): Place {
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
export function sumsOf(line: Float32Array): Float64Array {
  const sum = new Float64Array(line.length + 1);
  for (let i = 0; i < line.length; i++) sum[i + 1] = sum[i]! + Math.max(0, line[i]!);
  return sum;
}

/** Grey parts of a code's shape between paper on both sides: what is left of the bars after a strong blur */
export function findGreyPlaces(line: Float32Array, sum: Float64Array, center: number, count: number): Place[] {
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
export function findPlaces(line: Float32Array, sum: Float64Array, center: number, count: number): Place[] {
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
