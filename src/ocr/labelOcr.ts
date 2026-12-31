/**
 * On-device OCR for nutrition labels (Hebrew + English), no cloud involved.
 *
 * Tesseract's WASM core, worker and language models are served from the app's
 * own origin (`/ocr`, synced from node_modules by `scripts/sync-ocr-assets.mjs`)
 * and are only loaded the first time a label is scanned, so they add nothing
 * to startup or to the main bundle.
 */
import type { Page, Worker as TesseractWorker } from 'tesseract.js';
import { mergeOcrPasses, type OcrLine } from '@/core/labelParser';

const OCR_BASE = `${import.meta.env.BASE_URL}ocr/`;
const IDLE_SHUTDOWN_MS = 90_000;
const TARGET_LONG_SIDE = 1800;

let workerPromise: Promise<TesseractWorker> | null = null;
let idleTimer: number | null = null;
let progressListener: ((pct: number) => void) | null = null;
let loadedLangs: 'heb+eng' | 'eng' = 'heb+eng';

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

async function getWorker(): Promise<TesseractWorker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      // Only the SIMD build is shipped (every browser/WebView since 2021) to keep the app small
      if (!simdSupported()) throw new Error('Label scanning is not supported on this device');
      const { createWorker, PSM } = await import('tesseract.js');
      const worker = await createWorker(['heb', 'eng'], 1, {
        workerPath: `${OCR_BASE}worker.min.js`,
        corePath: `${OCR_BASE}tesseract-core-simd-lstm.wasm.js`,
        langPath: OCR_BASE,
        // Models ship uncompressed: Android packaging strips `.gz` from asset names
        gzip: false,
        // Blob workers cannot importScripts() a same-origin path inside some WebViews
        workerBlobURL: false,
        logger: (m: { status: string; progress: number }) => {
          if (m.status === 'recognizing text') progressListener?.(m.progress);
        },
      });
      loadedLangs = 'heb+eng';
      await worker.setParameters({
        // Treat the label as one block of text rows so each nutrient stays on its own line
        tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
        preserve_interword_spaces: '1',
      });
      return worker;
    })().catch((err) => {
      workerPromise = null;
      throw err;
    });
  }
  return workerPromise;
}

function scheduleShutdown() {
  if (idleTimer !== null) window.clearTimeout(idleTimer);
  // Free the ~100 MB WASM heap once the user is done scanning
  idleTimer = window.setTimeout(() => {
    const pending = workerPromise;
    workerPromise = null;
    idleTimer = null;
    void pending?.then((w) => w.terminate()).catch(() => undefined);
  }, IDLE_SHUTDOWN_MS);
}

/**
 * Scale to an OCR-friendly size, convert to grayscale and stretch contrast.
 * Small label print reads far better upscaled; huge photos are downscaled so
 * recognition stays fast on phones.
 */
export function prepareLabelImage(source: CanvasImageSource, width: number, height: number): HTMLCanvasElement {
  const scale = Math.min(3, Math.max(0.25, TARGET_LONG_SIDE / Math.max(width, height)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return canvas;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = img.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < px.length; i += 4) {
    const g = (px[i]! * 77 + px[i + 1]! * 150 + px[i + 2]! * 29) >> 8;
    px[i] = g;
    hist[g]!++;
  }
  // Stretch between the 2nd and 98th percentile so glare or shadows don't flatten the text
  const total = px.length / 4;
  let lo = 0;
  let hi = 255;
  for (let acc = 0; lo < 255 && (acc += hist[lo]!) < total * 0.02; lo++);
  for (let acc = 0; hi > 0 && (acc += hist[hi]!) < total * 0.02; hi--);
  const range = Math.max(1, hi - lo);
  for (let i = 0; i < px.length; i += 4) {
    const v = Math.max(0, Math.min(255, ((px[i]! - lo) * 255) / range));
    px[i] = px[i + 1] = px[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function linesOf(page: Page): OcrLine[] {
  const lines: OcrLine[] = [];
  for (const block of page.blocks ?? []) {
    for (const para of block.paragraphs ?? []) {
      for (const line of para.lines ?? []) {
        lines.push({ text: line.text, y0: line.bbox.y0, y1: line.bbox.y1 });
      }
    }
  }
  return lines;
}

async function useLanguages(worker: TesseractWorker, langs: 'heb+eng' | 'eng') {
  if (loadedLangs === langs) return;
  const { PSM } = await import('tesseract.js');
  await worker.reinitialize(langs === 'eng' ? 'eng' : 'heb+eng', 1);
  await worker.setParameters({
    tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
    preserve_interword_spaces: '1',
  });
  loadedLangs = langs;
}

/**
 * Recognize the text on a prepared label image. Rejects when OCR is unavailable.
 *
 * Two passes over the same image: Hebrew + English for the row labels, then
 * English only for the numbers (the Hebrew model drops decimal points and
 * misreads digits). `mergeOcrPasses` joins them line by line.
 */
export async function recognizeLabelText(
  image: HTMLCanvasElement,
  onProgress?: (pct: number) => void
): Promise<string> {
  if (idleTimer !== null) {
    window.clearTimeout(idleTimer);
    idleTimer = null;
  }
  try {
    const worker = await getWorker();
    await useLanguages(worker, 'heb+eng');
    progressListener = (p) => onProgress?.(p * 0.6);
    const first = await worker.recognize(image, {}, { blocks: true });
    const primary = linesOf(first.data);
    // Purely Latin labels are already read correctly in the first pass
    if (!/[\u0590-\u05FF]/.test(first.data.text ?? '')) return first.data.text ?? '';

    await useLanguages(worker, 'eng');
    progressListener = (p) => onProgress?.(0.6 + p * 0.4);
    const second = await worker.recognize(image, {}, { blocks: true });
    return mergeOcrPasses(primary, linesOf(second.data));
  } finally {
    progressListener = null;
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
