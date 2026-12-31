import { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { cleanBarcode, isPlausibleScan } from '@/core/barcode';
import { haptics } from '@/core/haptics';
import { useCamera, visibleVideoRect } from '@/hooks/useCamera';
import { CameraViewport } from './CameraViewport';

interface BarcodeScannerSheetProps {
  open: boolean;
  onClose: () => void;
  onDetected: (barcode: string) => void;
}

type NativeDetector = {
  detect: (v: HTMLVideoElement) => Promise<Array<{ rawValue: string; boundingBox?: DOMRectReadOnly }>>;
};
type NativeDetectorCtor = new (opts: { formats: string[] }) => NativeDetector;

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'];
const DETECT_INTERVAL_MS = 90;

export function BarcodeScannerSheet({ open, onClose, onDetected }: BarcodeScannerSheetProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [manualCode, setManualCode] = useState('');
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;

  const camera = useCamera({
    active: open,
    videoRef,
    defaultZoom: 1.5,
    zoomStorageKey: 'joule:barcodeZoom',
  });
  const live = camera.status === 'live';
  const zoomRef = useRef(camera.zoom);
  zoomRef.current = camera.zoom;

  useEffect(() => {
    if (!open || !live) return;
    const video = videoRef.current;
    if (!video) return;
    let active = true;
    let timer = 0;
    let stopZxing: (() => void) | null = null;
    // A scan is reported exactly once per camera session, even if the decoder keeps firing
    let reported = false;
    // A code whose checksum fails is accepted only after the same value is read twice in a row
    let pending = '';

    const accept = (raw: string) => {
      if (!active || reported) return;
      const code = cleanBarcode(raw);
      if (!code) return;
      if (!isPlausibleScan(code)) {
        if (pending !== code) {
          pending = code;
          return;
        }
      }
      reported = true;
      haptics.success();
      onDetectedRef.current(code);
    };

    // Frames hold the camera's full view: ignore codes outside the zoomed preview
    const isVisible = (box?: DOMRectReadOnly) => {
      if (!box || !video.videoWidth || !video.clientHeight) return true;
      const { sx, sy, sw, sh } = visibleVideoRect(
        video.videoWidth,
        video.videoHeight,
        video.clientWidth / video.clientHeight,
        zoomRef.current
      );
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      return x >= sx && x <= sx + sw && y >= sy && y <= sy + sh;
    };

    const Detector = (window as unknown as { BarcodeDetector?: NativeDetectorCtor }).BarcodeDetector;
    if (Detector) {
      // Native BarcodeDetector (Android Chrome / WebView): fast and battery-friendly
      const detector = new Detector({ formats: FORMATS });
      const tick = async () => {
        if (!active || reported) return;
        try {
          const found = await detector.detect(video);
          for (const f of found) if (isVisible(f.boundingBox)) accept(f.rawValue);
        } catch {
          // ignore transient frame errors
        }
        timer = window.setTimeout(() => void tick(), DETECT_INTERVAL_MS);
      };
      void tick();
    } else {
      // Fallback to @zxing/browser, dynamically imported so the main bundle stays small
      void import('@zxing/browser').then(({ BrowserMultiFormatReader }) => {
        if (!active) return;
        const reader = new BrowserMultiFormatReader();
        void reader
          .decodeFromVideoElement(video, (result) => {
            if (result) accept(result.getText());
          })
          .then((controls) => {
            if (active) stopZxing = () => controls.stop();
            else controls.stop();
          })
          .catch(() => undefined);
      });
    }

    return () => {
      active = false;
      window.clearTimeout(timer);
      stopZxing?.();
    };
  }, [open, live]);

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = cleanBarcode(manualCode);
    if (!cleaned) return;
    haptics.tap();
    onDetected(cleaned);
    setManualCode('');
  };

  return (
    <BottomSheet open={open} onClose={onClose} keepMounted title="Barcode">
      <div className="space-y-4">
        <CameraViewport
          videoRef={videoRef}
          camera={camera}
          frame="barcode"
          hint="Center the barcode"
        />

        <form onSubmit={submitManual} className="flex gap-2">
          <input
            type="text"
            inputMode="numeric"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="Barcode (EAN / UPC)"
            className="h-11 flex-1 rounded-xl bg-[#31374B] px-3.5 text-sm text-white placeholder:text-zinc-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_4px_12px_rgba(0,0,0,0.22)] focus:bg-[#373E54] focus:outline-none"
          />
          <button
            type="submit"
            aria-label="Look up barcode"
            className="glass-fab flex h-11 w-12 shrink-0 items-center justify-center rounded-xl text-[#161A25] transition duration-100 active:scale-95"
          >
            <Search className="h-4 w-4 stroke-[2.4]" />
          </button>
        </form>
      </div>
    </BottomSheet>
  );
}
