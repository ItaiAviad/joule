/**
 * On-device OCR for nutrition labels (Hebrew + English), no cloud involved.
 *
 * Tesseract's WASM core, worker and language models are served from the app's
 * own origin (`/ocr`, synced from node_modules by `scripts/sync-ocr-assets.mjs`)
 * and are only loaded the first time a label is scanned, so they add nothing
 * to startup or to the main bundle.
 */
import type { Page, Worker as TesseractWorker } from 'tesseract.js';
import { findRows, flattenLight, removeLines, unbend, type GrayImage } from '@/core/labelImage';
import { repairWords, type Glyph } from '@/core/labelGlyphs';
import { isHebrewLabel, mergeOcrPasses, type OcrLine } from '@/core/labelParser';

const OCR_BASE = `${import.meta.env.BASE_URL}ocr/`;
const IDLE_SHUTDOWN_MS = 90_000;
const TARGET_LONG_SIDE = 1500;

type Lang = 'heb' | 'eng';
let workers: Record<Lang, Promise<TesseractWorker>> | null = null;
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
  const old = workers;
  workers = null;
  for (const w of old ? Object.values(old) : []) void w.then((x) => x.terminate()).catch(() => undefined);
}

/** One reader per language, so both read the picture at the same time. */
function getWorkers(): Record<Lang, Promise<TesseractWorker>> {
  workers ??= { heb: startWorker('heb'), eng: startWorker('eng') };
  return workers;
}

function scheduleShutdown() {
  if (idleTimer !== null) window.clearTimeout(idleTimer);
  // Free the memory of the readers once the user is done scanning
  idleTimer = window.setTimeout(() => {
    idleTimer = null;
    stopWorkers();
  }, IDLE_SHUTDOWN_MS);
}

/** Loads the readers ahead of the first picture. A failure shows up when a picture is read. */
export function warmLabelReader(): void {
  for (const w of Object.values(getWorkers())) w.catch(() => undefined);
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

/** Level, evenly lit, dark on white and without table lines: see `core/labelImage`. */
export function prepareLabelImage(source: CanvasImageSource, width: number, height: number): { canvas: HTMLCanvasElement; clean: GrayImage } {
  // The small picture is enough to tell the shape of the rows and the polarity
  const small = flattenLight(toGray(source, width, height, 600));
  const { tilt, bend } = findRows(small);
  const level = unbend(toGray(source, width, height, TARGET_LONG_SIDE, tilt), bend);
  const clean = removeLines(flattenLight(level, small.lightText));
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
  return { canvas, clean };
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
  const done: Record<Lang, number> = { heb: 0, eng: 0 };
  onRead = (lang, pct) => {
    done[lang] = pct;
    onProgress?.((done.heb + done.eng) / 2);
  };
  try {
    const { canvas, clean } = prepareLabelImage(source, width, height);
    const ready = getWorkers();
    const [heb, eng] = await Promise.all(
      [ready.heb, ready.eng].map(async (w) => linesOf((await (await w).recognize(canvas, {}, { blocks: true })).data, clean))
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
