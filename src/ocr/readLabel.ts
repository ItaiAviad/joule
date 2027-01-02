/**
 * Reads the nutrition table of a photo. On Android the phone's own reader does most of the work: it
 * is fast and sees numbers even in the dark, but knows no Hebrew. So for a Hebrew label the names
 * come from Tesseract and from the order of the table. A browser uses Tesseract for everything.
 */
import { parseNutritionLabel, type LabelField, type ParsedLabel } from '@/core/labelParser';
import { nameRows } from '@/core/labelOrder';
import { joinLooks, rowsOfReader, type ReaderLine, type ReaderRows } from '@/core/labelRows';
import { findHebrewTable } from '@/core/labelTable';
import { native } from '@/native';
import { closeUp, recognizeLabel, recognizeNames, toCanvas } from './labelOcr';

/** Enough pixels for small print; more only takes longer */
const LOOK_SIDE = 1800;

let pictures = 0;
/** What the phone itself reads in a picture, or null where it has no reader or fails */
function phoneLook(picture: HTMLCanvasElement): Promise<ReaderLine[] | null> {
  const phone = native();
  if (!phone?.readText) return Promise.resolve(null);
  const id = ++pictures;
  return new Promise((done) => {
    const finish = (lines: ReaderLine[] | null) => {
      window.clearTimeout(timer);
      window.removeEventListener('joule-text', hear);
      done(lines);
    };
    const hear = (e: Event) => {
      const answer = (e as CustomEvent<{ id: number; lines: ReaderLine[] | null }>).detail;
      if (answer.id === id) finish(answer.lines);
    };
    const timer = window.setTimeout(() => finish(null), 3000);
    window.addEventListener('joule-text', hear);
    phone.readText!(id, picture.toDataURL('image/jpeg', 0.9).split(',')[1]!);
  });
}

const textOf = ({ rows }: ReaderRows) => rows.map((r) => r.text).join('\n');
const complete = (label: ParsedLabel) => label.confidence === 1 && label.matched >= 6;

/** The surer of two readings, with what only the other one found. */
function joinLabels(a: ParsedLabel, b: ParsedLabel): ParsedLabel {
  const score = (l: ParsedLabel) => l.confidence * 10 + l.matched;
  const [base, more] = score(b) > score(a) ? [b, a] : [a, b];
  if (base.basis !== more.basis || more.matched === 0) return base;
  const values = { ...base.values };
  for (const [field, value] of Object.entries(more.values) as [LabelField, number][]) values[field] ??= value;
  return { ...base, values, servingGrams: base.servingGrams ?? more.servingGrams, matched: Object.keys(values).length };
}

interface PhoneOptions {
  onProgress?: (part: number) => void;
  /** One of many pictures: give up at once when there is no label in it, the next one comes soon */
  live?: boolean;
}

/** A photo that the phone's reader can work with. Reads Latin labels at once, Hebrew ones in steps. */
async function readOnPhone(photo: HTMLCanvasElement, { onProgress, live }: PhoneOptions): Promise<ParsedLabel | null> {
  const { width, height } = photo;
  const first = await phoneLook(photo);
  if (!first) return null;
  onProgress?.(0.3);
  let rows = rowsOfReader(first, width, height);
  const latin = parseNutritionLabel(textOf(rows));
  if (complete(latin) || (live && latin.matched >= 3)) return latin;

  let table = latin.matched >= 3 ? null : findHebrewTable(rows);
  if (live && (table?.rows.length ?? 0) < 5) return null;
  const sizes = rows.rows.map((r) => r.y1 - r.y0).sort((a, b) => a - b);
  const line = table?.height ?? sizes[sizes.length >> 1];
  if (!line) return latin;
  const levels = (table?.rows ?? []).map((r) => r.level);
  const near = closeUp(photo, width, height, {
    line,
    anchor: table?.edge ?? width / 2,
    top: table ? Math.min(...levels) - line * 3 : 0,
    low: table ? Math.max(...levels) + line * 3 : height,
  }, rows);
  const names = table ? recognizeNames(near, near.column(table.edge)) : null;
  names?.catch(() => undefined);
  const second = await phoneLook(toCanvas(near.light));
  onProgress?.(0.6);
  if (!table) {
    const again = second && rowsOfReader(second, near.light.width, near.light.height);
    return again ? joinLabels(latin, parseNutritionLabel(textOf(again))) : latin;
  }

  if (second) {
    const placed = second.map((l) => ({
      ...l,
      words: l.words.map((w) => ({ ...w, p: [0, 2, 4, 6].flatMap((i) => near.toPhoto(w.p[i]!, w.p[i + 1]!)) })),
    }));
    rows = rowsOfReader(joinLooks(first, placed), width, height);
    table = findHebrewTable(rows) ?? table;
  }
  // The names, at the heights of the rows that they belong to
  const { levelAt } = rows;
  const lines = (await names!).map((l) => {
    const x = near.column(table!.edge);
    const at = (y: number) => levelAt(...near.toPhoto(x, y));
    return { ...l, y0: at(l.y0), y1: at(l.y1) };
  });
  const named = nameRows(table, lines);
  return named ? parseNutritionLabel(named.text) : latin;
}

function shrink(source: CanvasImageSource, width: number, height: number, side: number): HTMLCanvasElement {
  const scale = Math.min(1, side / Math.max(width, height));
  const photo = document.createElement('canvas');
  photo.width = Math.round(width * scale);
  photo.height = Math.round(height * scale);
  const ctx = photo.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, photo.width, photo.height);
  return photo;
}

/** True where labels can be read from the live picture: the browser's reader is too slow for it. */
export const canReadLive = (): boolean => Boolean(native()?.readText);

/** What one picture of the live camera tells, or null when it shows no label. */
export const glanceAtLabel = (frame: HTMLCanvasElement): Promise<ParsedLabel | null> =>
  readOnPhone(shrink(frame, frame.width, frame.height, LOOK_SIDE), { live: true });

/** Reads a label from a photo of any size. `matched` is 0 when there is none in it. */
export async function readLabel(
  source: CanvasImageSource,
  width: number,
  height: number,
  onProgress?: (part: number) => void
): Promise<ParsedLabel> {
  if (native()?.readText) {
    const label = await readOnPhone(shrink(source, width, height, LOOK_SIDE), { onProgress });
    if (label) return label;
  }
  return parseNutritionLabel(await recognizeLabel(source, width, height, onProgress));
}
