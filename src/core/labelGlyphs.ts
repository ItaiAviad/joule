/**
 * Repairs two systematic misreads of the text recognizer with the picture as proof:
 * a decimal point that it skipped ("7.5" -> "75") and a "g" that it read as a digit
 * ("8g" -> "89"). Nothing changes unless the point or the low letter is in the pixels.
 */
import type { GrayImage } from '@/core/labelImage';

export interface Glyph {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const isDigit = (g: Glyph) => /^\d$/.test(g.text);
const isPoint = (g: Glyph | undefined) => g !== undefined && /^[.,]$/.test(g.text);
/** What the recognizer makes of a "g" that follows a number */
const MAYBE_G = /^[\d¢€qa]$/;

/** Rows with ink in columns x0..x1 of a glyph: [first, last], or none */
function inkRows({ data, width, height }: GrayImage, x0: number, x1: number, y0: number, y1: number, ink: number) {
  let rows: [number, number] | undefined;
  for (let y = Math.max(0, y0); y < Math.min(height, y1); y++)
    for (let x = Math.max(0, x0); x < Math.min(width, x1); x++)
      if (data[y * width + x]! < ink) {
        rows = [rows?.[0] ?? y, y];
        break;
      }
  return rows;
}

/** True when the glyph sits lower than the digit before it, top and bottom: a "g", not a "9" */
function isLow(glyph: Glyph, digit: Glyph, image: GrayImage): boolean {
  const h = digit.y1 - digit.y0;
  if (glyph.y1 <= digit.y1 + h * 0.13) return false;
  // The box can include a part of the glyphs beside it, so the rows come from the pixels in its middle
  const w = glyph.x1 - glyph.x0;
  const rows = inkRows(image, glyph.x0 + Math.round(w * 0.3), glyph.x1 - Math.round(w * 0.2), glyph.y0, glyph.y1, 128);
  return rows !== undefined && rows[0] > digit.y0 + h * 0.1 && rows[1] > digit.y1 + h * 0.1;
}

/** The point or comma drawn between two digits: a small separate mark that sits on the baseline. */
function markBetween(a: Glyph, b: Glyph, base: Glyph, image: GrayImage): '' | '.' | ',' {
  const h = base.y1 - base.y0;
  // A point is paler than the digits in a soft picture
  let dark = 255;
  for (let y = base.y0; y < base.y1; y++)
    for (let x = a.x0; x < a.x1; x++) dark = Math.min(dark, image.data[y * image.width + x] ?? 255);
  const ink = 255 - (255 - dark) * 0.3;
  // Marks are [left, right, top, low]: runs of columns with ink between empty columns
  const marks: [number, number, number, number][] = [];
  let open = false;
  for (let x = a.x0; x < b.x1; x++) {
    const rows = inkRows(image, x, x + 1, base.y0, Math.round(base.y1 + h * 0.3), ink);
    const last = marks[marks.length - 1];
    if (rows && open && last) [last[1], last[2], last[3]] = [x, Math.min(last[2], rows[0]), Math.max(last[3], rows[1])];
    else if (rows) marks.push([x, x, ...rows]);
    open = rows !== undefined;
  }
  const found = marks.slice(1, -1).filter(([left, right, top, low]) => {
    const size = [right - left + 1, low - top + 1];
    return Math.min(...size) >= Math.max(2, h * 0.07) && size[0]! <= h * 0.35 && top > base.y0 + h * 0.6 && low > base.y1 - h * 0.2;
  });
  if (found.length !== 1) return '';
  return found[0]![3] > base.y1 + h * 0.08 ? ',' : '.';
}

/** The glyphs of one text line, word by word -> the repaired words ('' for one that joined the word before it). */
export function repairWords(words: Glyph[][], image: GrayImage): string[] {
  const out: string[] = [];
  let prev: Glyph | undefined; // glyph before the current one on the line
  let digit: Glyph | undefined; // last digit
  let base: Glyph | undefined; // digit of the current number whose box ends highest: a comma or line can stretch a box
  let pointed = false; // the current number already has its point

  for (const word of words) {
    let text = '';
    let joins = false;
    for (let i = 0; i < word.length; i++) {
      const glyph = word[i]!;
      const h = base ? base.y1 - base.y0 : 0;
      const gap = prev ? glyph.x0 - prev.x1 : Infinity;
      const near = gap < h && gap > -h * 0.8; // boxes can overlap, but a Hebrew line goes on far to the left
      const afterDigit = near && digit !== undefined && prev === digit;
      const ends = !word[i + 1] || !/^[\d.,]$/.test(word[i + 1]!.text);
      if (afterDigit && ends && MAYBE_G.test(glyph.text) && isLow(glyph, base!, image)) {
        text += 'g';
        digit = undefined;
      } else if (isDigit(glyph)) {
        if (afterDigit && !pointed) {
          const mark = markBetween(digit!, glyph, base!, image);
          pointed = mark !== '';
          joins ||= pointed && i === 0;
          text += mark;
        } else if (near && isPoint(prev)) joins ||= i === 0;
        else if (!afterDigit) pointed = false;
        text += glyph.text;
        base = base && (afterDigit || isPoint(prev)) && near && glyph.y1 >= base.y1 ? base : glyph;
        digit = glyph;
      } else {
        pointed = isPoint(glyph) && afterDigit;
        text += glyph.text;
      }
      prev = glyph;
    }
    let before = out.length - 1;
    while (out[before] === '') before--;
    // "12" "5g" with a point between them is one number
    if (joins && before >= 0) out[before] += text;
    out.push(joins && before >= 0 ? '' : text);
  }
  return out;
}
