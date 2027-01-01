import { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { cleanBarcode } from '@/core/barcode';
import { haptics } from '@/core/haptics';
import { preloadBarcodeDecoder, useBarcodeReader } from '@/hooks/useBarcodeReader';
import { useCamera } from '@/hooks/useCamera';
import { CameraSheet } from './CameraSheet';

interface BarcodeScannerSheetProps {
  open: boolean;
  onClose: () => void;
  onDetected: (barcode: string) => void;
}

export function BarcodeScannerSheet({ open, onClose, onDetected }: BarcodeScannerSheetProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [manualCode, setManualCode] = useState('');
  const camera = useCamera({
    active: open,
    videoRef,
    defaultZoom: 1,
    zoomStorageKey: 'joule:barcodeZoom2',
    quality: 'fast',
  });
  useEffect(() => {
    if (open) preloadBarcodeDecoder();
  }, [open]);
  useBarcodeReader({
    active: open && camera.status === 'live',
    videoRef,
    zoom: camera.zoom,
    onRead: (code) => {
      haptics.scan();
      onDetected(code);
    },
  });

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = cleanBarcode(manualCode);
    if (!cleaned) return;
    haptics.tap();
    onDetected(cleaned);
    setManualCode('');
  };

  return (
    <CameraSheet
      open={open}
      onClose={onClose}
      keepMounted
      videoRef={videoRef}
      camera={camera}
      frame="barcode"
      hint="Center the barcode"
      controls={
        <form onSubmit={submitManual} className="flex gap-2.5">
          <input
            type="text"
            inputMode="numeric"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="Type a barcode"
            className="glass-input tabular h-12 min-w-0 flex-1 rounded-2xl px-4 text-sm text-white placeholder:text-zinc-500"
          />
          <button
            type="submit"
            aria-label="Look up barcode"
            className="glass-accent-violet flex h-12 w-14 shrink-0 items-center justify-center rounded-2xl text-white active:scale-95"
          >
            <Search className="h-5 w-5 stroke-[2.4]" />
          </button>
        </form>
      }
    />
  );
}
