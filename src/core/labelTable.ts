/** Finds the table of a Hebrew label in what the phone's reader saw: it reads the numbers, not the names. */
import type { ReaderRows } from '@/core/labelRows';

export interface TableRow {
  /** Height of the row, see `ReaderRows.levelAt` */
  level: number;
  /** The amounts, from the column beside the names outwards */
  amounts: string[];
}

export interface HebrewTable {
  /** Right of this x stand the names */
  edge: number;
  /** Usual height of a digit's line */
  height: number;
  rows: TableRow[];
  /** Heights of rows that hold "0.5", as in "less than 0.5" */
  halves: number[];
}

/** A number, perhaps with its unit or the start of "less than" */
export const AMOUNT = /^<?\d{1,5}(?:[.,]\d{1,3})?(?:\s?m?g|%|-?D|[*'.<>-])?$/;
const median = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;

interface Amount {
  row: number;
  level: number;
  x: number;
  x1: number;
  text: string;
}

/** The line from top to bottom, upright or leaning (seen from the side), that most amounts stand on */
function bestColumn(amounts: Amount[], width: number): Amount[] {
  let best: Amount[] = [];
  let least = Infinity;
  for (const a of amounts)
    for (const b of amounts) {
      if (b.level <= a.level) continue;
      const lean = (b.x - a.x) / (b.level - a.level);
      if (Math.abs(lean) > 0.6) continue;
      const rows = new Map<number, { amount: Amount; off: number }>();
      for (const c of amounts) {
        const off = Math.abs(c.x - a.x - lean * (c.level - a.level));
        if (off < width && off < (rows.get(c.row)?.off ?? Infinity)) rows.set(c.row, { amount: c, off });
      }
      const off = [...rows.values()].reduce((sum, r) => sum + r.off, 0) + Math.abs(lean) * width;
      if (rows.size > best.length || (rows.size === best.length && off < least)) {
        best = [...rows.values()].map((r) => r.amount);
        least = off;
      }
    }
  return best;
}

/** The table, or null when fewer than three amounts stand below each other. */
export function findHebrewTable({ rows }: ReaderRows): HebrewTable | null {
  const amounts = rows.flatMap(({ words = [], y0, y1 }, row) =>
    words.filter((w) => AMOUNT.test(w.text)).map((w) => ({ row, level: (y0 + y1) / 2, x: (w.x0 + w.x1) / 2, x1: w.x1, text: w.text }))
  );
  const height = median(amounts.map((a) => rows[a.row]!.y1 - rows[a.row]!.y0));
  const columns: Amount[][] = [];
  for (let rest = amounts; columns.length < 4; ) {
    const column = bestColumn(rest, height * 1.3);
    if (column.length < Math.max(3, (columns[0]?.length ?? 0) * 0.5)) break;
    columns.push(column);
    rest = rest.filter((a) => !column.includes(a));
  }
  const real = columns.sort((a, b) => median(b.map((w) => w.x)) - median(a.map((w) => w.x)));
  const first = real[0];
  if (!first) return null;
  return {
    halves: rows.filter((r) => /(?<!\d)0?[.,]5(?!\d)/.test(r.text)).map((r) => (r.y0 + r.y1) / 2),
    edge: Math.max(...first.map((a) => a.x1)) + height * 0.25,
    height,
    rows: rows
      .map((row, i) => ({ level: (row.y0 + row.y1) / 2, amounts: real.map((c) => c.find((a) => a.row === i)?.text ?? '') }))
      .filter((row) => row.amounts.some(Boolean)),
  };
}
