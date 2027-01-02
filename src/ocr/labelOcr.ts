/**
 * On-device OCR for nutrition labels (Hebrew + English), no cloud involved.
 *
 * Tesseract's WASM core, worker and language models are served from the app's
 * own origin (`/ocr`, synced from node_modules by `scripts/sync-ocr-assets.mjs`)
 * and are only loaded the first time a label is scanned, so they add nothing
 * to startup or to the main bundle.
 */
import { native } from '@/native';
import type { ImageLike, Page, Worker as TesseractWorker } from 'tesseract.js';
import { cutRows, findRows, flattenLight, removeLines, unbend, type GrayImage } from '@/core/labelImage';
import { repairWords, type Glyph } from '@/core/labelGlyphs';
import type { ReaderRows } from '@/core/labelRows';
import { isHebrewLabel, mergeOcrPasses, type OcrLine } from '@/core/labelMerge';

const OCR_BASE = `${import.meta.env.BASE_URL}ocr/`;
const IDLE_SHUTDOWN_MS = 90_000;
const TARGET_LONG_SIDE = 1500;

type Lang = 'heb' | 'eng';
const workers = new Map<Lang, Promise<TesseractWorker>>();
let idleTimer: number | null = null;
let onRead: ((lang: Lang, pct: number) => void) | null = null;

function simdSupported(): boolean {
  try {
    // Minimal module using a v128 constant; validates only on SIMD-capable engines
    return WebAssembly.validate(
      new Uint8Array([
        0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0,
        253, 15, 253, 98, 11,
      ])
    );
  } catch {
    return false;
  }
}

async function startWorker(lang: Lang): Promise<TesseractWorker> {
  // Only the SIMD build is shipped (every browser/WebView since 2021) to keep the app small
  if (!simdSupported()) throw new Error('Label scanning is not supported on this device');
  const { createWorker, PSM } = await import('tesseract.js');
  const worker = await createWorker(lang, 1, {
    workerPath: `${OCR_BASE}worker.min.js`,
    corePath: `${OCR_BASE}tesseract-core-simd-lstm.wasm.js`,
    langPath: OCR_BASE,
    // Models ship uncompressed: Android packaging strips `.gz` from asset names
    gzip: false,
    // Blob workers cannot importScripts() a same-origin path inside some WebViews
    workerBlobURL: false,
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') onRead?.(lang, m.progress);
    },
  });
  await worker.setParameters({
    // Treat the label as one block of text rows so each nutrient stays on its own line
    tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
    preserve_interword_spaces: '1',
  });
  return worker;
}

function stopWorkers() {
  for (const w of workers.values()) void w.then((x) => x.terminate()).catch(() => undefined);
  workers.clear();
  native()?.closeReader?.();
}

/** One reader per language, so both read the picture at the same time. */
function getWorker(lang: Lang): Promise<TesseractWorker> {
  const worker = workers.get(lang) ?? startWorker(lang);
  workers.set(lang, worker);
  return worker;
}

function scheduleShutdown() {
  if (idleTimer !== null) window.clearTimeout(idleTimer);
  // Free the memory of the readers once the user is done scanning
  idleTimer = window.setTimeout(() => {
    idleTimer = null;
    stopWorkers();
  }, IDLE_SHUTDOWN_MS);
}

/** The phone reads Latin text and numbers itself, so the Android app has no English model (`build.gradle`) */
const languages = (): Lang[] => (native()?.readText ? ['heb'] : ['heb', 'eng']);

/** Loads the readers ahead of the first picture. A failure shows up when a picture is read. */
export function warmLabelReader(): void {
  for (const lang of languages()) getWorker(lang).catch(() => undefined);
  native()?.warmReader?.();
  scheduleShutdown();
}

/** The picture at `longSide` pixels, turned by `tilt` degrees to level its rows, in gray. */
function toGray(source: CanvasImageSource, width: number, height: number, longSide: number, tilt = 0): GrayImage {
  const scale = Math.min(3, longSide / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height); // under a picture with transparent parts
  // The straight picture stays in the corners that the turn leaves empty
  if (tilt !== 0) ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((-tilt * Math.PI) / 180);
  ctx.drawImage(source, -canvas.width / 2, -canvas.height / 2, canvas.width, canvas.height);
  const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const data = new Uint8ClampedArray(canvas.width * canvas.height);
  for (let i = 0; i < data.length; i++) data[i] = (px[i * 4]! * 77 + px[i * 4 + 1]! * 150 + px[i * 4 + 2]! * 29) >> 8;
  return { data, width: canvas.width, height: canvas.height };
}

export function toCanvas(clean: GrayImage): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = clean.width;
  canvas.height = clean.height;
  const ctx = canvas.getContext('2d');
  const img = new ImageData(clean.width, clean.height);
  for (let i = 0; i < clean.data.length; i++) {
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = clean.data[i]!;
    img.data[i * 4 + 3] = 255;
  }
  ctx?.putImageData(img, 0, 0);
  return canvas;
}

/** As a PGM file. Given a canvas, the reader waits until the browser makes a PNG of it: 4 seconds on a phone. */
function asFile({ data, width, height }: GrayImage): ImageLike {
  const head = new TextEncoder().encode(`P5\n${width} ${height}\n255\n`);
  const file = new Uint8Array(head.length + data.length);
  file.set(head);
  file.set(data, head.length);
  return file as unknown as ImageLike;
}

/** Level, evenly lit, dark on white and without table lines: see `core/labelImage`. */
export function prepareLabelImage(source: CanvasImageSource, width: number, height: number): GrayImage {
  // The small picture is enough to tell the shape of the rows and the polarity
  const small = flattenLight(toGray(source, width, height, 600));
  const { tilt, bend } = findRows(small);
  const level = unbend(toGray(source, width, height, TARGET_LONG_SIDE, tilt), bend);
  return removeLines(flattenLight(level, small.lightText));
}

/** Height of a line in the picture that a reader gets for its closer look */
const LINE_HEIGHT = 40;

interface Closeup {
  /** Evenly lit paper */
  light: GrayImage;
  /** Where a point of the picture lies in the photo, and the other way for a column */
  toPhoto: (x: number, y: number) => [number, number];
  column: (x: number) => number;
}

/**
 * A part of the photo once more, as a reader likes it: straight rows, letters of the best size.
 * `top`..`low` are row heights. Short words tell little about how the rows run on, so the picture
 * itself corrects their shape; they keep their height at the column `anchor`.
 */
export function closeUp(
  source: CanvasImageSource,
  width: number,
  height: number,
  { top, low, line, anchor }: { top: number; low: number; line: number; anchor: number },
  { heightAt }: ReaderRows
): Closeup {
  const scale = Math.min(3, LINE_HEIGHT / line, 2600 / Math.max(width, height));
  const gray = toGray(source, width, height, Math.max(width, height) * scale);
  const s = gray.width / width;
  // A small picture is enough to see how the rows run
  const small = toGray(source, width, height, Math.min(1000, gray.width, gray.height));
  const k = small.width / width;
  const { tilt, bend } = findRows(
    flattenLight(cutRows(small, [0, small.width, top * k, low * k], (x, level) => heightAt(x / k, level / k) * k))
  );
  const half = width / 2;
  const slope = Math.tan((tilt * Math.PI) / 180);
  const lower = (x: number) => slope * (x - half) + bend * width * (x / half - 1) ** 2;
  const still = lower(anchor);
  /** In pixels of the photo */
  const at = (x: number, level: number) => heightAt(x, level) + lower(x) - still;
  return {
    light: flattenLight(cutRows(gray, [0, gray.width, top * s, low * s], (x, level) => at(x / s, level / s) * s)),
    toPhoto: (x, y) => [x / s, at(x / s, top + y / s)],
    column: (x) => x * s,
  };
}

function linesOf(page: Page, image: GrayImage): OcrLine[] {
  const lines = (page.blocks ?? []).flatMap((b) => b.paragraphs ?? []).flatMap((p) => p.lines ?? []);
  return lines.map((line) => {
    const words = line.words ?? [];
    const glyphs: Glyph[][] = words.map((w) => (w.symbols ?? []).map((s) => ({ text: s.text, ...s.bbox })));
    const texts = repairWords(glyphs, image);
    // Table line remains stretch the box of the line, so its height comes from its words
    const real = words.filter((w) => /[\p{L}\d]/u.test(w.text)).map((w) => w.bbox);
    const middle = (side: 'y0' | 'y1') => real.map((b) => b[side]).sort((a, b) => a - b)[real.length >> 1] ?? line.bbox[side];
    return {
      text: texts.filter(Boolean).join(' '),
      y0: middle('y0'),
      y1: middle('y1'),
      words: words.map(({ bbox }, i) => ({ text: texts[i]!, x0: bbox.x0, x1: bbox.x1 })).filter((w) => w.text),
    };
  });
}

/**
 * Reads the text of a photographed label. Rejects when OCR is unavailable.
 *
 * Two readers work at the same time: the Hebrew one reads the row names, the English one reads
 * the numbers (the Hebrew model drops decimal points) and Latin labels. `mergeOcrPasses` joins
 * them line by line.
 */
export async function recognizeLabel(
  source: CanvasImageSource,
  width: number,
  height: number,
  onProgress?: (pct: number) => void
): Promise<string> {
  if (idleTimer !== null) window.clearTimeout(idleTimer);
  const langs = languages();
  const done: Record<Lang, number> = { heb: 0, eng: 0 };
  onRead = (lang, pct) => {
    done[lang] = pct;
    onProgress?.((done.heb + done.eng) / langs.length);
  };
  try {
    const clean = prepareLabelImage(source, width, height);
    const [heb, eng = heb] = await Promise.all(
      langs.map(async (lang) => linesOf((await (await getWorker(lang)).recognize(asFile(clean), {}, { blocks: true })).data, clean))
    );
    return isHebrewLabel(heb!) ? mergeOcrPasses(heb!, eng!) : eng!.map((l) => l.text.trim()).join('\n');
  } catch (err) {
    stopWorkers(); // Start clean on the next try
    throw err;
  } finally {
    onRead = null;
    scheduleShutdown();
  }
}

/** Reads only the Hebrew names in a close-up, from `from` to the right. Lines are in its pixels. */
export async function recognizeNames({ light }: Closeup, from: number): Promise<OcrLine[]> {
  if (idleTimer !== null) window.clearTimeout(idleTimer);
  try {
    const left = Math.max(0, Math.round(from));
    const names = removeLines(cutRows(light, [left, light.width, 0, light.height], (_, y) => y));
    const { data } = await (await getWorker('heb')).recognize(asFile(names), {}, { blocks: true });
    return linesOf(data, names).map((l) => ({ ...l, words: l.words?.map((w) => ({ ...w, x0: w.x0 + left, x1: w.x1 + left })) }));
  } catch (err) {
    stopWorkers();
    throw err;
  } finally {
    scheduleShutdown();
  }
}

/** Decode a picked photo (gallery / native camera) into a drawable bitmap. */
export async function loadImageFile(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number }> {
  if ('createImageBitmap' in window) {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bmp, width: bmp.width, height: bmp.height };
    } catch {
      // fall through to <img> decoding
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}
