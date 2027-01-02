import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { ParsedLabel } from '@/core/labelParser';
import { haptics } from '@/core/haptics';
import { photoDataUrl } from '@/core/images';
import { captureFrame, useCamera } from '@/hooks/useCamera';
import { useLabelReader } from '@/hooks/useLabelReader';
import { useOnSheetClosed } from '@/hooks/useOnSheetClosed';
import { CameraSheet } from './CameraSheet';
import { CaptureBar } from './CaptureBar';

interface LabelScannerSheetProps {
  open: boolean;
  onClose: () => void;
  /** Called with the parsed label once at least a couple of rows were recognized */
  onParsed: (label: ParsedLabel) => void;
}

type Phase = 'aim' | 'reading' | 'failed';

/**
 * Offline nutrition label scanner. On Android it reads the live picture and finishes by itself. The
 * shutter and a picked photo read one picture, in Hebrew and English. The values go to the food form
 * for review. Nothing leaves the device.
 */
export function LabelScannerSheet({ open, onClose, onParsed }: LabelScannerSheetProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [phase, setPhase] = useState<Phase>('aim');
  const [progress, setProgress] = useState(0);
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const [failure, setFailure] = useState('');
  const runRef = useRef(0);

  const camera = useCamera({
    // Release the camera while OCR runs: it frees memory and CPU on low-end phones
    active: open && phase !== 'reading',
    videoRef,
    defaultZoom: 1.5,
    zoomStorageKey: 'joule:labelZoom',
  });

  // Load the reader while the user aims, so the scan starts at once
  useEffect(() => {
    if (open) void import('@/ocr/labelOcr').then((m) => m.warmLabelReader());
    else runRef.current++;
  }, [open]);

  const finish = (label: ParsedLabel) => {
    haptics.success();
    onParsed(label);
  };
  const seen = useLabelReader({
    active: open && phase === 'aim' && camera.status === 'live',
    videoRef,
    zoom: camera.zoom,
    onRead: finish,
  });

  useOnSheetClosed(open, () => {
    setPhase('aim');
    setSnapshot(null);
    setProgress(0);
    setFailure('');
  });

  const readImage = async (source: CanvasImageSource, width: number, height: number) => {
    const run = ++runRef.current;
    setSnapshot(photoDataUrl(source, width, height, 720, 0.7));
    setPhase('reading');
    setProgress(0);
    try {
      const { readLabel } = await import('@/ocr/readLabel');
      const parsed = await readLabel(source, width, height, (pct) => {
        if (runRef.current === run) setProgress(pct);
      });
      if (runRef.current !== run) return;
      if (parsed.matched >= 2) return finish(parsed);
      setFailure('Fill the frame with the table. Hold the phone still.');
      setPhase('failed');
    } catch (err) {
      if (runRef.current !== run) return;
      setFailure(
        err instanceof Error && /not supported/i.test(err.message)
          ? err.message
          : 'The label reader did not start. Try again.'
      );
      setPhase('failed');
    }
  };

  const capture = () => {
    const frame = camera.status === 'live' ? captureFrame(videoRef.current, camera.zoom) : null;
    if (!frame) return;
    void readImage(frame, frame.width, frame.height);
  };

  const pickFile = async (file: File) => {
    try {
      const { loadImageFile } = await import('@/ocr/labelOcr');
      const img = await loadImageFile(file);
      await readImage(img.source, img.width, img.height);
    } catch {
      setFailure('The image did not open.');
      setPhase('failed');
    }
  };

  const reset = () => {
    runRef.current++;
    setSnapshot(null);
    setPhase('aim');
  };

  return (
    <CameraSheet
      open={open}
      onClose={onClose}
      videoRef={videoRef}
      camera={camera}
      frame="label"
      hint={seen ? 'Hold still' : 'Fill the frame'}
      idleLabel={phase === 'reading' ? '' : undefined}
      controls={
        <CaptureBar
          ready={camera.status === 'live' && phase === 'aim'}
          onCapture={capture}
          onPickFile={(file) => void pickFile(file)}
          pickDisabled={phase === 'reading'}
          onRetry={phase === 'failed' ? reset : undefined}
        />
      }
    >
          {phase !== 'aim' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#141824]">
              {snapshot && (
                <img
                  src={snapshot}
                  alt=""
                  className={`absolute inset-0 h-full w-full object-cover ${
                    phase === 'reading' ? 'opacity-45' : 'opacity-25'
                  }`}
                />
              )}
              {phase === 'reading' ? (
                <div className="glass-floating relative flex w-[70%] flex-col items-center gap-2.5 rounded-2xl px-4 py-3.5">
                  <div className="flex items-center gap-2 text-xs font-medium text-zinc-100">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-pale" />
                    <span>Reading label</span>
                    <span className="tabular text-zinc-400">{Math.round(progress * 100)}%</span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-accent transition-[width] duration-200"
                      style={{ width: `${Math.max(4, Math.round(progress * 100))}%` }}
                    />
                  </div>
                </div>
              ) : (
                <div className="relative flex max-w-[260px] flex-col items-center gap-3 px-4 text-center">
                  <p className="text-sm font-semibold text-white">Couldn't read the label</p>
                  <p className="text-xs leading-relaxed text-zinc-300">{failure}</p>
                </div>
              )}
            </div>
          )}
    </CameraSheet>
  );
}
