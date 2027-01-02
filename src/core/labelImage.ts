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

/**
 * True for light text on a dark pack. In a small tile with text most pixels are paper, so the middle
 * pixel (by brightness) is near the paper end. Each tile has one vote, so neither the edge of the
 * pack nor a thick line decides for the whole picture.
 */
function isLightText({ data, width, height }: GrayImage): boolean {
  const size = Math.max(12, Math.round(Math.min(width, height) / 16));
  let votes = 0;
  for (let y0 = Math.round(height / 10); y0 + size < height * 0.9; y0 += size)
    for (let x0 = Math.round(width / 10); x0 + size < width * 0.9; x0 += size) {
      const tile: number[] = [];
      for (let y = y0; y < y0 + size; y += 2)
        for (let x = x0; x < x0 + size; x++) tile.push(data[y * width + x]!);
      tile.sort((a, b) => a - b);
      const at = (part: number) => tile[Math.floor(part * (tile.length - 1))]!;
      const [dark, middle, light] = [at(0.03), at(0.5), at(0.97)];
      if (light - dark > 40) votes += (light + dark - 2 * middle) / (light - dark);
    }
  return votes > 0;
}

/** Evens out light and shadow and returns dark text on white, whatever the pack looked like. */
export function flattenLight(img: GrayImage, lightText?: boolean): GrayImage & { lightText: boolean } {
  const { data, width, height } = img;
  const radius = Math.max(8, Math.round(Math.min(width, height) / 40));
  const mean = localMean(img, radius);
  const inverted = lightText ?? isLightText(img);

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
    out[i] = ((ratio - 0.4) / 0.5) * 255;
  }
  return { data: out, width, height, lightText: inverted };
}

/** A thin unbroken run of ink in one row (or column) of pixels */
interface Run {
  row: number;
  from: number;
  to: number;
  thick: number;
  /** The line that it is part of; `from` and `to` are its ends */
  line: { from: number; to: number; into?: Run['line'] };
}

/**
 * Paints table lines white. A line is a chain of thin runs of ink, long in all: a curved pack or a
 * slight tilt breaks it into steps. Letters are too thick, and joined ones have stems on their bar.
 */
export function removeLines({ data, width, height }: GrayImage): GrayImage {
  // The same ink by rows and by columns: both passes then read memory in order, which is much faster
  const ink = new Uint8Array(data.length);
  const turned = new Uint8Array(data.length);
  for (let y = 0, i = 0; y < height; y++)
    for (let x = 0; x < width; x++, i++) if (data[i]! < 255 * INK_RATIO) ink[i] = turned[x * height + y] = 1;
  const clear = new Uint8Array(data.length);
  const side = Math.min(width, height);
  const scan = (mask: Uint8Array, rows: number, length: number, minLine: number, at: (row: number, i: number) => number) => {
    /** First and last row of the ink around a pixel, or nothing when that is more than a line */
    const across = (row: number, i: number, limit: number): [number, number] | undefined => {
      let [low, high] = [row, row];
      while (low > 0 && row - low <= limit && mask[(low - 1) * length + i]) low--;
      while (high < rows - 1 && high - row <= limit && mask[(high + 1) * length + i]) high++;
      return high - low < limit ? [low, high] : undefined;
    };
    /** Usual thickness of a run, or 0 when it is too thick in many places */
    const thickness = (row: number, from: number, run: number): number => {
      const limit = Math.min(side / 30, Math.max(side / 12, run) / 10);
      const points = Math.min(24, run);
      const seen: number[] = [];
      for (let p = 0; p < points; p++) {
        const rows = across(row, from + Math.floor(((p + 0.5) * run) / points), limit);
        if (rows) seen.push(rows[1] - rows[0] + 1);
      }
      return seen.length < points * 0.8 ? 0 : seen.sort((a, b) => a - b)[seen.length >> 1]!;
    };
    const lineOf = (run: Run) => {
      while (run.line.into) run.line = run.line.into;
      return run.line;
    };
    const runs: Run[] = [];
    let above: Run[] = [];
    for (let row = 0; row < rows; row++) {
      const here: Run[] = [];
      let from = -1;
      for (let i = 0; i <= length; i++) {
        const on = i < length && mask[row * length + i] === 1;
        if (on && from < 0) from = i;
        if (on || from < 0) continue;
        const thick = i - from >= minLine / 4 ? thickness(row, from, i - from) : 0;
        if (thick > 0) here.push({ row, from, to: i, thick, line: { from, to: i } });
        from = -1;
      }
      for (const run of here)
        for (const other of above) {
          if (other.from > run.to || other.to < run.from) continue;
          const [line, joined] = [lineOf(run), lineOf(other)];
          if (line === joined) continue;
          line.from = Math.min(line.from, joined.from);
          line.to = Math.max(line.to, joined.to);
          joined.into = line;
        }
      runs.push(...here);
      above = here;
    }
    for (const run of runs) {
      const line = lineOf(run);
      if (line.to - line.from < minLine) continue;
      for (let i = run.from; i < run.to; i++) {
        const [low, high] = across(run.row, i, run.thick + 2) ?? [run.row, run.row];
        for (let row = low; row <= high; row++) clear[at(row, i)] = 1;
      }
    }
  };
  scan(ink, height, width, side / 12, (y, x) => y * width + x);
  // Strokes of letters stand upright too, but a line between columns is several rows long
  scan(turned, width, height, side / 6, (x, y) => y * width + x);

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

/** How the rows run: turned by `tilt` degrees, and curved on a round pack */
export interface RowShape {
  /** Positive = clockwise */
  tilt: number;
  /** How much lower a row is at the sides than in the middle, as a part of the width */
  bend: number;
}

/**
 * Shape of the text rows, from a small flattened image. At the right shape the rows line up, so ink
 * gathers in few pixel rows.
 */
export function findRows({ data, width, height }: GrayImage, maxTilt = 8, maxBend = 0.06): RowShape {
  const half = width / 2;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[y * width + x]! >= 255 * 0.6) continue;
      xs.push(x - half);
      ys.push(y);
    }
  }
  if (xs.length < 50) return { tilt: 0, bend: 0 };
  const sharpness = ({ tilt, bend }: RowShape) => {
    const slope = Math.tan((tilt * Math.PI) / 180);
    const curve = (bend * width) / (half * half);
    const offset = Math.ceil(Math.abs(slope) * half + Math.abs(bend) * width) + 1;
    const rows = new Float64Array(height + 2 * offset);
    for (let i = 0; i < xs.length; i++) rows[Math.round(ys[i]! - xs[i]! * (slope + xs[i]! * curve)) + offset]!++;
    let sum = 0;
    for (let r = 1; r < rows.length; r++) sum += (rows[r]! - rows[r - 1]!) ** 2;
    return sum;
  };
  let shape: RowShape = { tilt: 0, bend: 0 };
  let top = sharpness(shape);
  /** Tries shapes around the best one; a bend has to win clearly, since most packs are flat */
  const search = (tiltStep: number, tilts: number, bendStep: number, bends: number) => {
    const from = shape;
    for (let b = -bends; b <= bends; b++)
      for (let t = -tilts; t <= tilts; t++) {
        const next = { tilt: from.tilt + t * tiltStep, bend: from.bend + b * bendStep };
        const sum = sharpness(next) / (next.bend === 0 ? 1 : 1.1);
        if (sum > top) [top, shape] = [sum, next];
      }
  };
  search(0.5, maxTilt * 2, 0.015, Math.round(maxBend / 0.015));
  search(0.1, 4, 0.004, shape.bend === 0 ? 0 : 3);
  return shape;
}

/**
 * Cuts out columns x0..x1 and the rows at level y0..y1, straightened: `heightAt` tells where a row
 * passes at x. In one column, equal steps of the level are equal steps in the picture.
 */
export function cutRows(
  { data, width, height }: GrayImage,
  [x0, x1, y0, y1]: [number, number, number, number],
  heightAt: (x: number, level: number) => number
): GrayImage {
  const [w, h] = [Math.max(1, Math.round(x1 - x0)), Math.max(1, Math.round(y1 - y0))];
  const out = new Uint8ClampedArray(w * h);
  for (let x = 0; x < w; x++) {
    const from = Math.min(width - 1, Math.max(0, Math.round(x0 + x)));
    const first = heightAt(x0 + x, y0);
    const step = (heightAt(x0 + x, y0 + h) - first) / h;
    for (let y = 0; y < h; y++) {
      const at = Math.min(height - 1.001, Math.max(0, first + step * y));
      const row = Math.floor(at);
      const part = at - row;
      const i = row * width + from;
      out[y * w + x] = data[i]! * (1 - part) + data[i + width]! * part;
    }
  }
  return { data: out, width: w, height: h };
}

/** Straightens rows that curve around a pack: each column moves up by its part of the bend. */
export function unbend(img: GrayImage, bend: number): GrayImage {
  const { data, width, height } = img;
  if (bend === 0) return img;
  const out = new Uint8ClampedArray(data.length);
  const half = width / 2;
  for (let x = 0; x < width; x++) {
    const shift = bend * width * ((x - half) / half) ** 2;
    const whole = Math.floor(shift);
    const part = shift - whole;
    for (let y = 0; y < height; y++) {
      const from = Math.min(height - 1, Math.max(0, y + whole));
      const next = Math.min(height - 1, from + 1);
      out[y * width + x] = data[from * width + x]! * (1 - part) + data[next * width + x]! * part;
    }
  }
  return { data: out, width, height };
}
