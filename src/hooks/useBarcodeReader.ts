import { useEffect, useRef, type RefObject } from 'react';
import { createScanGate } from '@/core/scanGate';
import { visibleVideoRect } from './useCamera';

type Detector = { detect: (source: CanvasImageSource) => Promise<Array<{ rawValue: string }>> };
type DetectorCtor = {
  new (opts: { formats: string[] }): Detector;
  getSupportedFormats?: () => Promise<string[]>;
};
type Decode = (canvas: HTMLCanvasElement) => Promise<string[]>;

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'];
/** Widest picture given to the decoder: enough for thin bars, small enough to stay fast */
const MAX_WIDTH = 1280;
const PAUSE_MS = 30;
/** Height of the part that is read, compared with its width */
const BAND = 0.85;

/** The phone's own decoder, or null where it is missing or cannot read product codes */
async function nativeDecoder(): Promise<Decode | null> {
  const Ctor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  if (!Ctor) return null;
  try {
    const supported = (await Ctor.getSupportedFormats?.()) ?? FORMATS;
    const formats = FORMATS.filter((f) => supported.includes(f));
    if (!formats.includes('ean_13')) return null;
    const detector = new Ctor({ formats });
    return async (canvas) => (await detector.detect(canvas)).map((r) => r.rawValue);
  } catch {
    return null;
  }
}

/** JavaScript decoder, loaded only when it is needed */
async function zxingDecoder(): Promise<Decode> {
  const { BarcodeFormat, BinaryBitmap, DecodeHintType, HTMLCanvasElementLuminanceSource, HybridBinarizer, MultiFormatReader } =
    await import('@zxing/library');
  const reader = new MultiFormatReader();
  reader.setHints(
    new Map<number, unknown>([
      [
        DecodeHintType.POSSIBLE_FORMATS,
        [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.CODE_128],
      ],
      [DecodeHintType.TRY_HARDER, true],
    ])
  );
  return async (canvas) => {
    try {
      const bitmap = new BinaryBitmap(new HybridBinarizer(new HTMLCanvasElementLuminanceSource(canvas)));
      return [reader.decodeWithState(bitmap).getText()];
    } catch {
      return []; // No code in this frame
    }
  };
}

/** Loads the decoder while the camera still opens, so the first barcode does not wait for it. */
export const preloadBarcodeDecoder = (): void =>
  void nativeDecoder().then((decoder) => (decoder ? null : import('@zxing/library')));

interface BarcodeReaderOptions {
  active: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  zoom: number;
  /** Runs once for each time the reader becomes active */
  onRead: (code: string) => void;
}

/**
 * Reads barcodes from the middle of the camera picture that the user sees. Decoding only that part
 * is faster than the whole frame, and a zoomed preview gives the decoder a larger barcode.
 */
export function useBarcodeReader({ active, videoRef, zoom, onRead }: BarcodeReaderOptions): void {
  const latest = useRef({ zoom, onRead });
  latest.current = { zoom, onRead };

  useEffect(() => {
    if (!active) return;
    let running = true;
    let timer = 0;
    const gate = createScanGate();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const loop = async () => {
      let decode = await nativeDecoder();
      let native = decode !== null;
      decode ??= await zxingDecoder();
      let failures = 0;

      const tick = async () => {
        const video = videoRef.current;
        if (!running) return;
        if (video && ctx && video.videoWidth > 0 && video.clientHeight > 0) {
          const view = visibleVideoRect(
            video.videoWidth,
            video.videoHeight,
            video.clientWidth / video.clientHeight,
            latest.current.zoom
          );
          // Only the band around the guide frame: a tall picture would slow the decoder down
          const { sx, sw } = view;
          const sh = Math.min(view.sh, sw * BAND);
          const sy = view.sy + (view.sh - sh) / 2;
          const scale = Math.min(1, MAX_WIDTH / sw);
          canvas.width = Math.round(sw * scale);
          canvas.height = Math.round(sh * scale);
          ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
          try {
            for (const raw of await decode!(canvas)) {
              const code = gate(raw);
              if (!code || !running) continue;
              running = false;
              latest.current.onRead(code);
              return;
            }
            failures = 0;
          } catch {
            // Some phones offer the native decoder without the service behind it
            failures += 1;
            if (native && failures >= 5) {
              native = false;
              decode = await zxingDecoder();
            }
          }
        }
        if (running) timer = window.setTimeout(() => void tick(), PAUSE_MS);
      };
      await tick();
    };
    void loop();

    return () => {
      running = false;
      window.clearTimeout(timer);
    };
  }, [active, videoRef]);
}
