/**
 * Puts the words of the phone's own text reader back into the rows of the table. That reader gives
 * words in blocks (often column by column) and marks each with four corners, so a label that is
 * turned, curved or seen from the side still has all the facts needed to level it.
 */
import type { OcrLine } from '@/core/labelMerge';
import { AMOUNT } from '@/core/labelTable';

/** One line of `TextReader.java`; `p` holds x, y of the four corners: top left, top right, low right, low left */
export interface ReaderLine {
  text: string;
  words: { text: string; c: number; p: number[] }[];
}

interface Piece {
  text: string;
  x0: number;
  x1: number;
  /** Middle of the word, before and after the rows are level */
  x: number;
  y: number;
  level: number;
  height: number;
}

/**
 * Shape of the rows, from the middle of the picture in halves of its longer side. The row at height
 * `l` runs along `y = l + (turn + fan * l) * x + bow * x * x`: `turn` for a tilted phone, `fan` for
 * rows that meet far away (a label seen from the side), `bow` for a round pack.
 */
interface Shape {
  turn: number;
  fan: number;
  bow: number;
}

const levelOf = ({ turn, fan, bow }: Shape, x: number, y: number) => (y - turn * x - bow * x * x) / Math.max(0.3, 1 + fan * x);

/** Solves the 3 x 3 (or smaller) system `m` in place; its last column is the right side. */
function solve(m: number[][]): number[] {
  const n = m.length;
  for (let i = 0; i < n; i++) {
    const pivot = m[i]![i]!;
    if (Math.abs(pivot) < 1e-12) return new Array<number>(n).fill(0);
    for (let k = 0; k < n; k++) {
      if (k === i) continue;
      const part = m[k]![i]! / pivot;
      for (let j = i; j <= n; j++) m[k]![j]! -= part * m[i]![j]!;
    }
  }
  return m.map((row, i) => row[n]! / row[i]!);
}

/** A stretch of one row: from x0, y0 to x1, y1 */
interface Stretch {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** The shape that the stretches agree on (least squares); the long ones know it best. */
function fitShape(list: Stretch[], terms: 1 | 3): Shape {
  let shape: Shape = { turn: 0, fan: 0, bow: 0 };
  // The height of a row in the middle depends on the shape itself, so it takes a few rounds
  for (let round = 0; round < 4; round++) {
    const m = Array.from({ length: terms }, () => new Array<number>(terms + 1).fill(0));
    let total = 0;
    for (const { x0, y0, x1, y1 } of list) {
      const run = x1 - x0;
      const level = levelOf(shape, (x0 + x1) / 2, (y0 + y1) / 2);
      const v = [1, level, x0 + x1];
      total += run * run;
      for (let i = 0; i < terms; i++) {
        for (let j = 0; j < terms; j++) m[i]![j]! += run * run * v[i]! * v[j]!;
        m[i]![terms]! += run * (y1 - y0) * v[i]!;
      }
    }
    // Keeps a few lines at one height from guessing the rest of the picture
    for (let i = 1; i < terms; i++) m[i]![i]! += total * 0.004;
    const [turn = 0, fan = 0, bow = 0] = solve(m);
    shape = { turn, fan, bow };
  }
  return shape;
}

const median = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;

interface Row {
  words: Piece[];
  level: number;
  height: number;
}

/** Lines of the reader stay whole; each joins the row at its height that has room for it. */
function gather(pieces: Piece[][], shape: Shape): Row[] {
  for (const piece of pieces.flat()) piece.level = levelOf(shape, piece.x, piece.y);
  const rows: Row[] = [];
  const units = pieces
    .map((words) => ({
      words,
      level: median(words.map((w) => w.level)),
      height: median(words.map((w) => w.height)),
      width: words[words.length - 1]!.x1 - words[0]!.x0,
    }))
    .sort((p, q) => q.width - p.width);
  for (const unit of units) {
    let best: Row | undefined;
    let least = Infinity;
    for (const row of rows) {
      const off = Math.abs(row.level - unit.level);
      if (off >= least || off > Math.min(Math.max(row.height, unit.height) * 0.5, Math.min(row.height, unit.height) * 0.75)) continue;
      const taken = row.words.some((w) => unit.words.some((u) => Math.min(w.x1, u.x1) - Math.max(w.x0, u.x0) > unit.height * 0.5));
      if (!taken) [best, least] = [row, off];
    }
    if (best) best.words.push(...unit.words);
    else rows.push({ words: [...unit.words], level: unit.level, height: unit.height });
  }
  return rows;
}

export interface ReaderRows {
  rows: OcrLine[];
  /** The height of the row that goes through a point, measured in the middle of the picture */
  levelAt: (x: number, y: number) => number;
  /** The other way: where the row at `level` passes at `x` */
  heightAt: (x: number, level: number) => number;
}

/**
 * The rows from top to bottom, words from left to right. `width` and `height` are those of the
 * picture.
 */
export function rowsOfReader(lines: ReaderLine[], width: number, height: number): ReaderRows {
  const half = Math.max(width, height) / 2;
  const at = (p: number[], i: number) => [(p[i]! - width / 2) / half, (p[i + 1]! - height / 2) / half] as const;
  const pieces: Piece[][] = [];
  const stretches: Stretch[] = [];
  for (const line of lines) {
    const words = line.words
      .filter((w) => w.p.length === 8 && w.text.trim())
      .map(({ text, p }) => {
        const [tl, tr, br, bl] = [at(p, 0), at(p, 2), at(p, 4), at(p, 6)];
        return {
          text,
          x0: (tl[0] + bl[0]) / 2,
          y0: (tl[1] + bl[1]) / 2,
          x1: (tr[0] + br[0]) / 2,
          y1: (tr[1] + br[1]) / 2,
          height: Math.hypot(bl[0] - tl[0], bl[1] - tl[1]),
        };
      });
    if (words.length === 0) continue;
    const { x0, y0 } = words[0]!;
    const { x1, y1 } = words[words.length - 1]!;
    // Text that runs up the side of the pack is no row
    if (x1 <= x0 || Math.abs(y1 - y0) > x1 - x0) continue;
    if (x1 - x0 > median(words.map((w) => w.height)) * 2.5) stretches.push({ x0, y0, x1, y1 });
    pieces.push(words.map((w) => ({ ...w, x: (w.x0 + w.x1) / 2, y: (w.y0 + w.y1) / 2, level: 0 })));
  }

  // Lines that disagree with the rest (a slogan across the pack) lose their vote
  const slope = (s: Stretch) => (s.y1 - s.y0) / (s.x1 - s.x0);
  const usual = median(stretches.map(slope));
  const agree = stretches.filter((s) => Math.abs(slope(s) - usual) < 0.2);
  let shape = fitShape(agree, agree.length >= 4 ? 3 : 1);
  let rows = gather(pieces, shape);
  for (let round = 0; round < 2; round++) {
    // A row from the name to its numbers is a much longer stretch than any word in it
    const whole = rows.flatMap(({ words }) => {
      const [first, last] = [words.reduce((a, b) => (a.x < b.x ? a : b)), words.reduce((a, b) => (a.x > b.x ? a : b))];
      return last.x - first.x > 0.25 ? [{ x0: first.x, y0: first.y, x1: last.x, y1: last.y }] : [];
    });
    if (whole.length < 4) break;
    shape = fitShape([...agree, ...whole], 3);
    rows = gather(pieces, shape);
  }

  const levelAt = (x: number, y: number) => levelOf(shape, (x - width / 2) / half, (y - height / 2) / half) * half + height / 2;
  const level = rows
    .sort((p, q) => p.level - q.level)
    .map((row) => {
      const words = row.words.sort((p, q) => p.x - q.x);
      const middle = row.level * half + height / 2;
      return {
        text: words.map((w) => w.text).join(' '),
        y0: middle - (row.height * half) / 2,
        y1: middle + (row.height * half) / 2,
        words: words.map(({ text, x0, x1 }) => ({ text, x0: x0 * half + width / 2, x1: x1 * half + width / 2 })),
      };
    });
  const heightAt = (x: number, at: number) => {
    const [u, l] = [(x - width / 2) / half, (at - height / 2) / half];
    return (l + (shape.turn + shape.fan * l) * u + shape.bow * u * u) * half + height / 2;
  };
  return { rows: level, levelAt, heightAt };
}

/** A reader loses a decimal point or a whole number far more often than it makes one up */
const better = (a: string, b: string) => Number(AMOUNT.test(b)) - Number(AMOUNT.test(a)) || Number(/\d[.,]\d/.test(b)) - Number(/\d[.,]\d/.test(a));

/** Joins two looks at the same photo, both in its coordinates: what only one of them saw stays. */
export function joinLooks(first: ReaderLine[], second: ReaderLine[]): ReaderLine[] {
  const middle = ({ p }: ReaderLine['words'][number]) => [(p[0]! + p[2]! + p[4]! + p[6]!) / 4, (p[1]! + p[3]! + p[5]! + p[7]!) / 4] as const;
  const out = first.map((line) => ({ ...line, words: line.words.filter((w) => w.p.length === 8) }));
  const known = out.flatMap((line) => line.words.map((word, i) => ({ line, i, at: middle(word), size: Math.hypot(word.p[6]! - word.p[0]!, word.p[7]! - word.p[1]!), wide: Math.hypot(word.p[2]! - word.p[0]!, word.p[3]! - word.p[1]!) })));
  for (const line of second) {
    const fresh = line.words.filter((word) => {
      if (word.p.length !== 8) return false;
      const [x, y] = middle(word);
      const same = known.find((k) => Math.abs(k.at[1] - y) < k.size * 0.5 && Math.abs(k.at[0] - x) < Math.max(k.size * 0.6, k.wide * 0.5));
      if (!same) return true;
      const old = same.line.words[same.i]!;
      if (better(old.text, word.text) > 0) same.line.words[same.i] = { ...old, text: word.text };
      return false;
    });
    if (fresh.length > 0) out.push({ text: '', words: fresh });
  }
  return out;
}
