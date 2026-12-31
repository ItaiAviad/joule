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
  const [retryTick, setRetryTick] = useState(0);
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;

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
          setCameraError('Camera is not available. Enter the barcode below.');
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
                onDetectedRef.current(found[0].rawValue);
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
              onDetectedRef.current(result.getText());
            }
          });
        }
      } catch {
        setCameraError('Camera access is blocked. Enter the barcode below.');
        setScanning(false);
      }
    }

    // Start camera right after the 210ms sheet slide-up finishes so opening never stalls
    const timer = window.setTimeout(() => {
      if (active) void startCamera();
    }, 220);

    return () => {
      active = false;
      window.clearTimeout(timer);
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [open, retryTick]);

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.trim();
    if (!cleaned) return;
    haptics.tap();
    onDetected(cleaned);
    setManualCode('');
  };

  return (
    <BottomSheet open={open} onClose={onClose} keepMounted title="Barcode">
      <div className="space-y-4">
        <div className="surface-card relative aspect-[4/3] w-full overflow-hidden rounded-2xl">
          <video
            ref={videoRef}
            playsInline
            muted
            className="h-full w-full object-cover"
          />
          {/* Target reticle (only when camera is active) */}
          {!cameraError && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-28 w-56 rounded-2xl border-2 border-[#A78BFA]/85 shadow-[0_0_0_999px_rgba(0,0,0,0.45)]" />
            </div>
          )}
          {scanning && !cameraError && (
            <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-[#1C2130]/80 px-3 py-1 text-[0.76rem] text-[#C4B5FD] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl">
              <Loader2 className="h-3 w-3 animate-spin" />
              <span>Point at barcode</span>
            </div>
          )}
          {cameraError && (
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                setCameraError(null);
                setRetryTick((n) => n + 1);
              }}
              className="absolute inset-0 flex w-full flex-col items-center justify-center gap-3 bg-[#1B2030] bg-[radial-gradient(120%_90%_at_50%_0%,rgba(167,139,250,0.2),transparent_68%)] p-6 text-center transition active:scale-[0.99]"
            >
              <div className="glass-tile-violet flex h-12 w-12 items-center justify-center rounded-2xl text-[#C4B5FD]">
                <Camera className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">Camera unavailable</p>
                <p className="max-w-[240px] text-xs leading-relaxed text-zinc-300">
                  {cameraError}
                </p>
              </div>
              <span className="glass-btn rounded-xl px-3.5 py-1.5 text-xs font-medium text-white">
                Tap to allow camera
              </span>
            </button>
          )}
        </div>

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
