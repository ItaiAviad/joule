/** How an EAN-13 or UPC-A code looks, sharp and blurred. For `barcodeFit`. */


const LEFT = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
export const PARITY = ['000000', '001011', '001101', '001110', '010011', '011001', '011100', '010101', '010110', '011010'];
const flip = (bits: string) => [...bits].map((b) => (b === '1' ? '0' : '1')).join('');
/** Digits of the right half, then the 20 shapes of the left half: 0-9 odd, 10-19 even parity */
const RIGHT = LEFT.map(flip);
const SHAPES = [...LEFT, ...RIGHT.map((bits) => [...bits].reverse().join(''))];

export const MODULES = 95;
/** Samples of one module */
export const S = 3;
/** A digit has 7 modules; one window goes from the middle of a digit to the middle of the next */
const WINDOW = 7 * S;
/** A sample that is wrong by more than this is covered by something and says nothing more */
export const COVERED = 0.16;

/** Places where every code has the same edge: 1 from space to bar, -1 from bar to space */
export const EDGES: [number, number][] = [
  [0, 1], [1, -1], [2, 1], [46, 1], [47, -1], [48, 1], [49, -1], [93, -1], [94, 1], [95, -1],
  ...[3, 10, 17, 24, 31, 38, 45].map((u): [number, number] => [u, -1]),
  ...[50, 57, 64, 71, 78, 85, 92].map((u): [number, number] => [u, 1]),
];

/** Blur as the share of light that comes from each place around a sample, in samples */
export type Kernel = Float64Array;
const REACH = Math.floor(3.5 * S);
const kernelOf = (weight: (modules: number) => number): Kernel => {
  const k = Float64Array.from({ length: 2 * REACH + 1 }, (_, i) => weight((i - REACH) / S));
  const sum = k.reduce((a, b) => a + b, 0);
  return k.map((v) => v / sum);
};
export const KERNELS: Kernel[] = [
  ...[0.3, 0.6, 0.9, 1.2, 1.5, 1.8].map((sigma) => kernelOf((d) => Math.exp(-0.5 * (d / sigma) ** 2))),
  // A hand that moves smears the bars evenly over a distance
  ...[2.2, 3.2, 4.4, 5.8].map((length) => kernelOf((d) => Math.min(1, Math.max(0, (length / 2 - Math.abs(d)) * S + 0.5)))),
];

/** How dark the samples from..to of these modules are after the blur; white around them */
export function blurred(bits: string, from: number, to: number, kernel: Kernel): Float32Array {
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
export const HALF = Math.floor(3.5 * S);
const QUIET = '0000';
const known = new Map<Kernel, Templates>();
export function templatesOf(kernel: Kernel): Templates {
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

/** The modules of a code, 1 for a bar */
export const barsOf = (code: string): string =>
  `101${[...code.slice(1, 7)].map((d, n) => SHAPES[Number(d) + (PARITY[Number(code[0])]![n] === '1' ? 10 : 0)]).join('')}01010${[...code.slice(7)].map((d) => RIGHT[Number(d)]).join('')}101`;
