/**
 * Finds the bars of a barcode in a grey picture and turns them upright, so that a code that is
 * rotated, tilted or off center reads like a straight one. Pure pixel math, one pass per frame.
 */
export interface GrayImage {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface BarsRegion {
  /** Center of the bars, in pixels */
  x: number;
  y: number;
  /** Direction across the bars (radians): 0 for a code that stands upright */
  angle: number;
}

const BLOCKS = 16;
/** The bars all point the same way; text and pictures do not */
const MIN_COHERENCE = 0.08;

/** Averages RGBA pixels to grey (green counts twice, as the eye does) */
export function toGray(rgba: Uint8ClampedArray, width: number, height: number): GrayImage {
  const data = new Uint8ClampedArray(width * height);
  for (let i = 0, p = 0; i < data.length; i++, p += 4) {
    data[i] = (rgba[p]! + 2 * rgba[p + 1]! + rgba[p + 2]!) >> 2;
  }
  return { data, width, height };
}

/**
 * The place with the most parallel edges. The picture is cut in blocks; each block sums its
 * gradients (structure tensor), and neighbors are added up so that one line alone never wins.
 * `skip` leaves out the best places, for a second look when the first was not a barcode.
 */
export function findBars(image: GrayImage, skip = 0): BarsRegion | null {
  const found = barsIn(image, skip);
  if (found || Math.min(image.width, image.height) < 320) return found;
  // The noise of a dark picture hides the direction of the bars: a smaller picture has less of it
  const small = findBars(halve(image), skip);
  return small && { x: small.x * 2, y: small.y * 2, angle: small.angle };
}

function halve({ data, width, height }: GrayImage): GrayImage {
  const w = width >> 1;
  const h = height >> 1;
  const out = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = 2 * y * width + 2 * x;
      out[y * w + x] = (data[i]! + data[i + 1]! + data[i + width]! + data[i + width + 1]!) / 4;
    }
  }
  return { data: out, width: w, height: h };
}

function barsIn({ data, width, height }: GrayImage, skip: number): BarsRegion | null {
  const size = Math.max(8, Math.floor(Math.max(width, height) / BLOCKS));
  const cols = Math.max(1, Math.floor(width / size));
  const rows = Math.max(1, Math.floor(height / size));
  const xx = new Float64Array(cols * rows);
  const yy = new Float64Array(cols * rows);
  const xy = new Float64Array(cols * rows);
  for (let y = 1; y < rows * size - 1; y += 2) {
    const row = Math.floor(y / size) * cols;
    for (let x = 1; x < cols * size - 1; x++) {
      const i = y * width + x;
      // Differences inside 2x2 pixels: wider ones are blind to bars of 1-2 pixels
      const down = data[i + width + 1]! - data[i]!;
      const up = data[i + 1]! - data[i + width]!;
      const gx = down + up;
      const gy = down - up;
      const b = row + Math.floor(x / size);
      xx[b]! += gx * gx;
      yy[b]! += gy * gy;
      xy[b]! += gx * gy;
    }
  }

  const found: (BarsRegion & { score: number })[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let sxx = 0;
      let syy = 0;
      let sxy = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (r + dr < 0 || r + dr >= rows || c + dc < 0 || c + dc >= cols) continue;
          const b = (r + dr) * cols + c + dc;
          sxx += xx[b]!;
          syy += yy[b]!;
          sxy += xy[b]!;
        }
      }
      const energy = sxx + syy;
      if (energy === 0) continue;
      const coherence = Math.hypot(sxx - syy, 2 * sxy) / energy;
      if (coherence < MIN_COHERENCE) continue;
      found.push({
        x: (c + 0.5) * size,
        y: (r + 0.5) * size,
        angle: 0.5 * Math.atan2(2 * sxy, sxx - syy),
        score: energy * coherence * coherence,
      });
    }
  }
  found.sort((a, b) => b.score - a.score);
  // Every look goes to a different place, or to other bars in the same place
  const chosen: typeof found = [];
  for (const spot of found) {
    if (chosen.every((o) => Math.hypot(o.x - spot.x, o.y - spot.y) > size * 2.5)) chosen.push(spot);
    if (chosen.length > skip) return spot;
  }
  return null;
}

/**
 * Evens out light and contrast along each row: a shadow, a shine or a dark room then no longer
 * hides the bars from a decoder with one threshold for the whole row. Places without bars become
 * paper. `sharpen` is the distance over which blurred edges are made steep again.
 */
export function evenRows({ data, width, height }: GrayImage, reach: number, sharpen = 0): GrayImage {
  const out = new Uint8ClampedArray(data.length);
  const sum = new Float64Array(width + 1);
  const squares = new Float64Array(width + 1);
  const mean = new Float64Array(width);
  const spread = new Float64Array(width);
  for (let r = 0; r < height; r++) {
    const row = data.subarray(r * width, (r + 1) * width);
    for (let i = 0; i < width; i++) {
      const v = row[i]!;
      sum[i + 1] = sum[i]! + v;
      squares[i + 1] = squares[i]! + v * v;
    }
    let widest = 0;
    for (let i = 0; i < width; i++) {
      const from = Math.max(0, i - reach);
      const to = Math.min(width, i + reach + 1);
      mean[i] = (sum[to]! - sum[from]!) / (to - from);
      const variance = (squares[to]! - squares[from]!) / (to - from) - mean[i]! ** 2;
      spread[i] = Math.sqrt(Math.max(0, variance));
      widest = Math.max(widest, spread[i]!);
    }
    const least = Math.max(2, widest * 0.4);
    for (let i = 0; i < width; i++) {
      let v = row[i]!;
      if (sharpen) {
        const around = (row[Math.max(0, i - sharpen)]! + row[Math.min(width - 1, i + sharpen)]!) / 2;
        v += 1.2 * (v - around);
      }
      out[r * width + i] = 128 + (60 * (v - mean[i]! + 0.3 * least)) / Math.max(least, spread[i]!);
    }
  }
  return { data: out, width, height };
}

/**
 * A strip of the picture through the bars, turned so that they stand upright. Every row is the
 * average of several lines along the bars, which takes the noise of a dark picture away.
 */
export function uprightStrip(
  { data, width, height }: GrayImage,
  { x, y, angle }: BarsRegion,
  { rows = 15, rowGap = 6, average = 4, scale = 2 } = {}
): GrayImage {
  const length = Math.round(Math.min(Math.hypot(width, height), 1600) * scale);
  const out = new Uint8ClampedArray(length * rows);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < length; i++) {
      const along = (i - length / 2) / scale;
      let sum = 0;
      let count = 0;
      for (let k = 0; k < average; k++) {
        const across = (r - (rows - 1) / 2) * rowGap + (k - (average - 1) / 2) * 1.5;
        const px = x + along * cos - across * sin;
        const py = y + along * sin + across * cos;
        const x0 = Math.floor(px);
        const y0 = Math.floor(py);
        if (x0 < 0 || y0 < 0 || x0 >= width - 1 || y0 >= height - 1) continue;
        const fx = px - x0;
        const fy = py - y0;
        const at = y0 * width + x0;
        sum +=
          (data[at]! * (1 - fx) + data[at + 1]! * fx) * (1 - fy) +
          (data[at + width]! * (1 - fx) + data[at + width + 1]! * fx) * fy;
        count += 1;
      }
      // Outside of the picture counts as paper
      out[r * length + i] = count ? sum / count : 255;
    }
  }
  return { data: out, width: length, height: rows };
}
