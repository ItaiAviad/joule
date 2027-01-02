/**
 * Reads the bars of an EAN-13 or UPC-A code that are too blurred, dark, small or covered for a
 * decoder that looks for edges. It goes the other way round: it knows how every code looks when it
 * is blurred, and takes the one that fits the picture best among all codes with a right check digit.
 */
import type { BarsRegion, GrayImage } from './barcodeImage';
import { BEFORE, COUNT, betterLevels, coversIn, evenLevels, firstLevels, missOf, restOf, samplesAt, weightsOf, without } from './barcodeLevels';
import { HALF, KERNELS, type Kernel, PARITY, S, barsOf, blurred, templatesOf } from './barcodeShapes';
import { type Place, findGreyPlaces, findPlaces, linesThrough, meanOf, settle, sumsOf, toMiddle, turnExactly } from './barcodePlaces';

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
