// Copies the on-device OCR runtime (Tesseract WASM core, worker, Hebrew +
// English models) from node_modules into public/ocr so the nutrition label
// scanner works fully offline with no CDN. Runs automatically before dev/build.
// The files are git-ignored and only fetched by the browser when a label is
// actually scanned, so they never affect app startup.
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public', 'ocr');
const nm = join(root, 'node_modules');

const files = [
  ['tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
  ['@tesseract.js-data/heb/4.0.0_best_int/heb.traineddata.gz', 'heb.traineddata.gz'],
  ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'eng.traineddata.gz'],
];

mkdirSync(out, { recursive: true });
let copied = 0;
for (const [from, to] of files) {
  const src = join(nm, from);
  const dest = join(out, to);
  if (!existsSync(src)) {
    console.warn(`[ocr] missing ${from} — run npm install (label scanning will be unavailable)`);
    continue;
  }
  if (existsSync(dest) && statSync(dest).size === statSync(src).size) continue;
  copyFileSync(src, dest);
  copied++;
}
if (copied > 0) console.log(`[ocr] synced ${copied} OCR asset(s) to public/ocr`);
