/**
 * Clean-up of a photographed nutrition table before text recognition. Pure pixel math on one
 * byte per pixel, so it is testable without a browser.
 *
 * The recognizer reads dark text on an even white page well, and almost nothing when the photo
 * has table lines, shadows, light text on a dark pack or a tilt. These steps remove exactly that.
 */
export interface GrayImage {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Ink is this much darker than the paper around it */
const INK_RATIO = 0.8;

/** Mean brightness around each pixel (box filter, by running sums). */
function localMean({ data, width, height }: GrayImage, radius: number): Float32Array {
  const stride = width + 1;
  const sums = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += data[y * width + x]!;
      sums[(y + 1) * stride + x + 1] = sums[y * stride + x + 1]! + row;
    }
  }
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height, y + radius + 1);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width, x + radius + 1);
      const sum =
        sums[y1 * stride + x1]! - sums[y0 * stride + x1]! - sums[y1 * stride + x0]! + sums[y0 * stride + x0]!;
      out[y * width + x] = sum / ((x1 - x0) * (y1 - y0));
    }
  }
  return out;
}

/** Evens out light and shadow and returns dark text on white, whatever the pack looked like. */
export function flattenLight(img: GrayImage): GrayImage {
  const { data, width, height } = img;
  const radius = Math.max(8, Math.round(Math.min(width, height) / 40));
  const mean = localMean(img, radius);

  // Text covers the smaller part of its surroundings: if that part is the bright one, invert
  let darker = 0;
  let brighter = 0;
  for (let i = 0; i < data.length; i++) {
    const diff = data[i]! - mean[i]!;
    if (diff < -35) darker++;
    else if (diff > 35) brighter++;
  }
  const inverted = brighter > darker;

  // The mean of the pixels that are not ink is the paper itself
  const paper = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i++) {
    const v = inverted ? 255 - data[i]! : data[i]!;
    const m = inverted ? 255 - mean[i]! : mean[i]!;
    paper[i] = Math.max(v, m);
  }
  const level = localMean({ data: paper, width, height }, radius);

  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i++) {
    const v = inverted ? 255 - data[i]! : data[i]!;
    const ratio = v / Math.max(1, level[i]!);
    // Paper grain goes to white, ink keeps its soft edges
    out[i] = ((ratio - 0.35) / 0.55) * 255;
  }
  return { data: out, width, height };
}

/** Paints table lines white: long unbroken runs of ink that no letter has. */
export function removeLines({ data, width, height }: GrayImage): GrayImage {
  const ink = (i: number) => data[i]! < 255 * INK_RATIO;
  const clear = new Uint8Array(data.length);
  const scan = (outer: number, inner: number, at: (o: number, i: number) => number, minRun: number) => {
    for (let o = 0; o < outer; o++) {
      let start = -1;
      for (let i = 0; i <= inner; i++) {
        const on = i < inner && ink(at(o, i));
        if (on && start < 0) start = i;
        if (on || start < 0) continue;
        if (i - start >= minRun) for (let k = start; k < i; k++) clear[at(o, k)] = 1;
        start = -1;
      }
    }
  };
  const minRun = Math.round(Math.min(width, height) / 12);
  scan(height, width, (y, x) => y * width + x, minRun);
  scan(width, height, (x, y) => y * width + x, minRun);

  const out = new Uint8ClampedArray(data);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!clear[y * width + x]) continue;
      // The soft edge of the line goes too
      for (let d = -1; d <= 1; d++) {
        if (y + d >= 0 && y + d < height) out[(y + d) * width + x] = 255;
        if (x + d >= 0 && x + d < width) out[y * width + x + d] = 255;
      }
    }
  }
  return { data: out, width, height };
}

/**
 * Tilt of the text rows in degrees (positive = clockwise), from a small flattened image.
 * At the right angle the rows line up, so ink gathers in few pixel rows.
 */
export function findTilt({ data, width, height }: GrayImage, max = 8): number {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[y * width + x]! >= 255 * 0.6) continue;
      xs.push(x - width / 2);
      ys.push(y);
    }
  }
  if (xs.length < 50) return 0;
  const sharpness = (deg: number) => {
    const slope = Math.tan((deg * Math.PI) / 180);
    const offset = Math.ceil((Math.abs(slope) * width) / 2) + 1;
    const rows = new Float64Array(height + 2 * offset);
    for (let i = 0; i < xs.length; i++) rows[Math.round(ys[i]! - xs[i]! * slope) + offset]!++;
    let sum = 0;
    for (let r = 1; r < rows.length; r++) sum += (rows[r]! - rows[r - 1]!) ** 2;
    return sum;
  };
  const best = (from: number, to: number, step: number) => {
    let angle = 0;
    let top = -1;
    for (let a = from; a <= to + 1e-9; a += step) {
      const s = sharpness(a);
      if (s > top) [top, angle] = [s, a];
    }
    return angle;
  };
  const coarse = best(-max, max, 0.5);
  return best(coarse - 0.4, coarse + 0.4, 0.1);
}
