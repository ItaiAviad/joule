import { useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { cleanBarcode } from '@/core/barcode';
import { haptics } from '@/core/haptics';
import { useBarcodeReader } from '@/hooks/useBarcodeReader';
import { useCamera } from '@/hooks/useCamera';
import { CameraViewport } from './CameraViewport';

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
    defaultZoom: 1.5,
    zoomStorageKey: 'joule:barcodeZoom',
  });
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
    <BottomSheet open={open} onClose={onClose} keepMounted>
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
            className="glass-input h-11 min-w-0 flex-1 rounded-xl px-3.5 text-sm text-white placeholder:text-zinc-500"
          />
          <button
            type="submit"
            aria-label="Look up barcode"
            className="glass-btn flex h-11 w-12 shrink-0 items-center justify-center rounded-xl text-accent-pale active:scale-95"
          >
            <Search className="h-4 w-4 stroke-[2.4]" />
          </button>
        </form>
      </div>
    </BottomSheet>
  );
}
