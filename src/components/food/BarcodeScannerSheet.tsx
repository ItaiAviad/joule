import { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, Search } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { haptics } from '@/core/haptics';

interface BarcodeScannerSheetProps {
  open: boolean;
  onClose: () => void;
  onDetected: (barcode: string) => void;
}

export function BarcodeScannerSheet({
  open,
  onClose,
  onDetected,
}: BarcodeScannerSheetProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    let stream: MediaStream | null = null;
    let rafId = 0;

    async function startCamera() {
      setCameraError(null);
      setScanning(true);
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setCameraError('Camera unavailable in this browser. Enter barcode manually below.');
          setScanning(false);
          return;
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (!active || !videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();

        // Use native BarcodeDetector (Android Chrome / WebView) when available
        const Detector = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (v: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> } }).BarcodeDetector;
        if (Detector) {
          const detector = new Detector({
            formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'],
          });
          const tick = async () => {
            if (!active || !videoRef.current) return;
            try {
              const found = await detector.detect(videoRef.current);
              if (found.length > 0 && found[0]?.rawValue) {
                haptics.success();
                onDetected(found[0].rawValue);
                return;
              }
            } catch {
              // ignore transient frame errors
            }
            rafId = requestAnimationFrame(() => void tick());
          };
          rafId = requestAnimationFrame(() => void tick());
        } else {
          // Fallback to @zxing/browser dynamically imported so bundle stays fast
          const { BrowserMultiFormatReader } = await import('@zxing/browser');
          const reader = new BrowserMultiFormatReader();
          if (!active || !videoRef.current) return;
          void reader.decodeFromVideoElement(videoRef.current, (result) => {
            if (active && result) {
              haptics.success();
              onDetected(result.getText());
            }
          });
        }
      } catch {
        setCameraError('Camera permission denied or unavailable. Enter barcode manually below.');
        setScanning(false);
      }
    }

    void startCamera();

    return () => {
      active = false;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [open, onDetected]);

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.trim();
    if (!cleaned) return;
    haptics.tap();
    onDetected(cleaned);
    setManualCode('');
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="Scan Barcode" subtitle="Supports Israeli 729... & global EAN/UPC">
      <div className="space-y-4">
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-white/10 bg-black">
          <video
            ref={videoRef}
            playsInline
            muted
            className="h-full w-full object-cover"
          />
          {/* Target reticle */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-28 w-56 rounded-2xl border-2 border-emerald-400/80 shadow-[0_0_0_999px_rgba(0,0,0,0.45)]" />
          </div>
          {scanning && !cameraError && (
            <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/75 px-3 py-1 text-[11px] text-emerald-300">
              <Loader2 className="h-3 w-3 animate-spin" />
              <span>Point at barcode</span>
            </div>
          )}
          {cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/85 p-5 text-center text-xs text-zinc-400">
              <Camera className="h-6 w-6 text-zinc-500" />
              <p>{cameraError}</p>
            </div>
          )}
        </div>

        <form onSubmit={submitManual} className="flex gap-2">
          <input
            type="text"
            inputMode="numeric"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="Or type barcode (e.g. 7290004131074)"
            className="flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
          />
          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-black transition active:scale-95"
          >
            <Search className="h-4 w-4" />
            <span>Look up</span>
          </button>
        </form>
      </div>
    </BottomSheet>
  );
}
