import { useEffect, useRef, type RefObject } from 'react';
import { createScanGate } from '@/core/scanGate';
import type { DecodeRequest } from '@/core/barcodeWorker';
import { visibleVideoRect } from './useCamera';

type Detector = { detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue: string }>> };
type DetectorCtor = {
  new (opts: { formats: string[] }): Detector;
  getSupportedFormats?: () => Promise<string[]>;
};

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'];
/** Longest side of the picture given to the decoder: enough for thin bars, small enough to stay fast */
const MAX_SIDE = 1280;
/** Height of the guide area compared with its width; every third picture is the whole view */
const BAND = 0.85;
/** Rest between two readings, and never less than the reading took: the preview needs the phone too */
const PAUSE_MS = 110;
/** The phone's own decoder gets help when it finds nothing for this long */
const HELP_AFTER_MS = 2000;
/** The help is heavy work: without a rest it heats the phone, and a hot phone shows a slow picture */
const HELP_EVERY_MS = 700;

/** The phone's own decoder, or null where it is missing or cannot read product codes */
async function nativeDetector(): Promise<Detector | null> {
  const Ctor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  if (!Ctor) return null;
  try {
    const supported = (await Ctor.getSupportedFormats?.()) ?? FORMATS;
    const formats = FORMATS.filter((f) => supported.includes(f));
    return formats.includes('ean_13') ? new Ctor({ formats }) : null;
  } catch {
    return null;
  }
}

/** The JavaScript decoder runs in a worker that starts when it is first needed */
let worker: Worker | null = null;
const startWorker = (): Worker =>
  (worker ??= new Worker(new URL('../core/barcodeWorker.ts', import.meta.url), { type: 'module' }));
const stopWorker = () => {
  worker?.terminate();
  worker = null;
};

/** Loads the decoder while the camera still opens, so the first barcode does not wait for it. */
export const preloadBarcodeDecoder = (): void =>
  void nativeDetector().then((detector) => detector ?? startWorker());

/** The part of the camera picture to read now, without a copy through the main thread if possible */
async function grab(video: HTMLVideoElement, zoom: number, whole: boolean): Promise<ImageBitmap | ImageData> {
  const view = visibleVideoRect(
    video.videoWidth,
    video.videoHeight,
    video.clientWidth / video.clientHeight,
    zoom
  );
  const sh = Math.round(whole ? view.sh : Math.min(view.sh, view.sw * BAND));
  const sw = Math.round(view.sw);
  const sx = Math.round(view.sx);
  const sy = Math.round(view.sy + (view.sh - sh) / 2);
  const scale = Math.min(1, MAX_SIDE / Math.max(sw, sh));
  const width = Math.round(sw * scale);
  const height = Math.round(sh * scale);
  if (typeof OffscreenCanvas !== 'undefined') {
    return createImageBitmap(
      video, sx, sy, sw, sh,
      scale < 1 ? { resizeWidth: width, resizeHeight: height } : undefined
    );
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height);
}

interface BarcodeReaderOptions {
  active: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  zoom: number;
  /** Runs once for each time the reader becomes active */
  onRead: (code: string) => void;
}

/**
 * Reads barcodes at any angle from the camera picture that the user sees: mostly the area of the
 * guide frame, which is faster, and now and then the whole view. The phone's own decoder is used
 * when it has one. Where it has none, or finds nothing for a while, a JavaScript decoder reads
 * in the background.
 */
export function useBarcodeReader({ active, videoRef, zoom, onRead }: BarcodeReaderOptions): void {
  const latest = useRef({ zoom, onRead });
  latest.current = { zoom, onRead };

  useEffect(() => {
    if (!active) return;
    let running = true;
    let timer = 0;
    let frame = 0;
    let sent = 0;
    let workerBusy = false;
    let helpedAt = 0;
    const startedAt = performance.now();
    const gate = createScanGate();

    const accept = (raw: string | null) => {
      const code = raw && running ? gate(raw) : null;
      if (!code) return;
      running = false;
      latest.current.onRead(code);
    };

    const sendToWorker = (picture: ImageBitmap | ImageData) => {
      const target = startWorker();
      workerBusy = true;
      helpedAt = performance.now();
      target.onmessage = ({ data }: MessageEvent<string | null>) => {
        workerBusy = false;
        accept(data);
      };
      target.onerror = () => {
        workerBusy = false;
      };
      const request: DecodeRequest = { frame: sent++, picture };
      target.postMessage(request, 'close' in picture ? [picture] : [picture.data.buffer]);
    };

    const loop = async () => {
      let detector = await nativeDetector();
      let failures = 0;
      while (running) {
        const video = videoRef.current;
        const began = performance.now();
        const ready = video && video.videoWidth > 0 && video.clientHeight > 0;
        if (ready && (detector || !workerBusy)) {
          const help = !detector || (began - startedAt > HELP_AFTER_MS && began - helpedAt > HELP_EVERY_MS);
          try {
            const turn = detector ? frame++ : sent;
            const picture = await grab(video, latest.current.zoom, turn % 3 === 2);
            if (!running) break;
            if (detector) for (const { rawValue } of await detector.detect(picture)) accept(rawValue);
            failures = 0;
            if (running && help && !workerBusy) sendToWorker(picture);
            else if ('close' in picture) picture.close();
          } catch {
            // Some phones offer the native decoder without the service behind it
            failures += 1;
            if (failures >= 5) detector = null;
          }
        }
        const rest = Math.max(PAUSE_MS, performance.now() - began);
        await new Promise((resolve) => (timer = window.setTimeout(resolve, rest)));
      }
    };
    void loop();

    return () => {
      running = false;
      window.clearTimeout(timer);
      stopWorker();
    };
  }, [active, videoRef]);
}
