/** Joins the Hebrew and the Latin reading of one label picture into one text. */
import { namesNutrient, normalizeLabelText } from '@/core/labelParser';

export interface OcrLine {
  text: string;
  /** Vertical extent of the line in image pixels */
  y0: number;
  y1: number;
  /** The words with their horizontal extent, when the recognizer gives them */
  words?: { text: string; x0: number; x1: number }[];
}

const HEBREW_CHARS = /[\u0590-\u05FF]/;
const DIGIT_TOKEN = /\d+(?:[.,]\d+)?\s*%?/g;
// Standalone numbers only: digits glued to letters ("01125N", "M1%P") are the
// Latin model's misreadings of Hebrew glyphs, not values.
const STANDALONE_NUMBER = /(?<![\w'"%.,-])\d+(?:[.,]\d+)?\s*%?(?![\w'"-])/g;

/** True when at least two rows carry a Hebrew nutrient name (the Hebrew model also "reads" Latin text). */
export const isHebrewLabel = (lines: OcrLine[]): boolean =>
  lines.filter(({ text }) => {
    const hebrew = normalizeLabelText(text).replace(/[a-z]+/g, ' ');
    return HEBREW_CHARS.test(hebrew) && namesNutrient(hebrew);
  }).length >= 2;

/**
 * Combine two OCR passes over the same label image.
 *
 * A Hebrew model reads the row labels but often drops decimal points and
 * misreads digits; a Latin model reads the numbers reliably but not the
 * Hebrew. For every Hebrew nutrient row, the numbers are taken from the
 * vertically matching line of the digits pass. Numbers are reversed into
 * reading order (right-to-left: the column next to the label comes first).
 */
export function mergeOcrPasses(primary: OcrLine[], digits: OcrLine[]): string {
  const out: string[] = [];
  for (const line of primary) {
    const text = line.text.trim();
    if (!text) continue;
    const norm = normalizeLabelText(text);
    const isRow = namesNutrient(norm);
    if (!isRow || !HEBREW_CHARS.test(text) || /פחות|less than|</.test(norm)) {
      out.push(text);
      continue;
    }
    const mid = (line.y0 + line.y1) / 2;
    const height = Math.max(1, line.y1 - line.y0);
    let best: OcrLine | undefined;
    let bestDist = height * 0.6;
    for (const d of digits) {
      const dist = Math.abs((d.y0 + d.y1) / 2 - mid);
      if (dist < bestDist) {
        best = d;
        bestDist = dist;
      }
    }
    // Hebrew letters look like digits to the Latin model: skip what it read on top of a Hebrew word
    // (one lone letter is a digit that the Hebrew model misread, except the gram sign)
    const names = (line.words ?? []).filter((w) => /[א-ת].*[א-ת]|[גמ]|[א-ת]'|\([א-ת]/.test(w.text));
    // The label is right to left: what stands right of the name is the edge of the pack
    const nameEdge = Math.max(...names.map((n) => n.x1), -Infinity);
    const digitText = best?.words
      ? best.words
          .filter((d) => names.length === 0 || d.x0 < nameEdge)
          .filter((d) => !names.some((n) => (d.x0 + d.x1) / 2 > n.x0 && (d.x0 + d.x1) / 2 < n.x1))
          .map((d) => d.text)
          .join(' ')
      : best?.text;
    const nums = digitText ? (digitText.match(STANDALONE_NUMBER) ?? []).map((n) => n.trim()) : [];
    if (nums.length === 0) {
      out.push(text);
      continue;
    }
    out.push(`${text.replace(DIGIT_TOKEN, ' ').replace(/\s+/g, ' ').trim()} ${nums.reverse().join(' ')}`);
  }
  return out.join('\n');
}
