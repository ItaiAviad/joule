import { useEffect, useRef, useState } from 'react';
import { Aperture, ImageUp, Loader2, RotateCcw } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { parseNutritionLabel, type ParsedLabel } from '@/core/labelParser';
import { haptics } from '@/core/haptics';
import { useCamera, visibleVideoRect } from '@/hooks/useCamera';
import { CameraViewport } from './CameraViewport';

interface LabelScannerSheetProps {
  open: boolean;
  onClose: () => void;
  /** Called with the parsed label once at least a couple of rows were recognized */
  onParsed: (label: ParsedLabel) => void;
}

type Phase = 'aim' | 'reading' | 'failed';

const VIEWPORT_ASPECT = 3 / 4;

/**
 * Offline nutrition label scanner: capture (or pick) a photo of the nutrition
 * table, run on-device Hebrew + English OCR, and hand the parsed values back
 * to the food form for review. Nothing leaves the device.
 */
export function LabelScannerSheet({ open, onClose, onParsed }: LabelScannerSheetProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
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

  useEffect(() => {
    if (open) return;
    runRef.current++;
    setPhase('aim');
    setSnapshot(null);
    setProgress(0);
    setFailure('');
  }, [open]);

  const readImage = async (source: CanvasImageSource, width: number, height: number) => {
    const run = ++runRef.current;
    setPhase('reading');
    setProgress(0);
    try {
      const { prepareLabelImage, recognizeLabelText } = await import('@/ocr/labelOcr');
      const prepared = prepareLabelImage(source, width, height);
      setSnapshot(prepared.toDataURL('image/jpeg', 0.7));
      const text = await recognizeLabelText(prepared, (pct) => {
        if (runRef.current === run) setProgress(pct);
      });
      if (runRef.current !== run) return;
      const parsed = parseNutritionLabel(text);
      if (parsed.matched >= 2) {
        haptics.success();
        onParsed(parsed);
        return;
      }
      setFailure('No nutrition values were recognized. Fill the frame with the table and hold steady.');
      setPhase('failed');
    } catch (err) {
      if (runRef.current !== run) return;
      setFailure(
        err instanceof Error && /not supported/i.test(err.message)
          ? err.message
          : 'The label reader could not start. Check that the app finished installing, then try again.'
      );
      setPhase('failed');
    }
  };

  const capture = () => {
    const video = videoRef.current;
    if (!video || camera.status !== 'live' || !video.videoWidth) return;
    haptics.tap();
    // Capture exactly the framed region at the sensor's native resolution
    const { sx, sy, sw, sh } = visibleVideoRect(
      video.videoWidth,
      video.videoHeight,
      VIEWPORT_ASPECT,
      camera.zoom.mode === 'digital' ? camera.zoom.value : 1
    );
    const frame = document.createElement('canvas');
    frame.width = Math.round(sw);
    frame.height = Math.round(sh);
    frame.getContext('2d')?.drawImage(video, sx, sy, sw, sh, 0, 0, frame.width, frame.height);
    void readImage(frame, frame.width, frame.height);
  };

  const pickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const { loadImageFile } = await import('@/ocr/labelOcr');
      const img = await loadImageFile(file);
      await readImage(img.source, img.width, img.height);
    } catch {
      setFailure('That image could not be opened.');
      setPhase('failed');
    }
  };

  const reset = () => {
    haptics.tap();
    runRef.current++;
    setSnapshot(null);
    setPhase('aim');
  };

  return (
    <BottomSheet open={open} onClose={onClose} size="tall" title="Scan Label" subtitle="Reads on this device · Hebrew & English">
      <div className="space-y-4">
        <CameraViewport
          videoRef={videoRef}
          camera={camera}
          frame="label"
          aspectClass="aspect-[3/4]"
          hint="Fill the frame with the nutrition table"
          idleLabel={phase === 'reading' ? '' : 'Starting camera'}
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
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C4B5FD]" />
                    <span>Reading label</span>
                    <span className="tabular text-zinc-400">{Math.round(progress * 100)}%</span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-[#7C6CF6] transition-[width] duration-200"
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
        </CameraViewport>

        <div className="grid grid-cols-[48px_1fr_48px] items-center gap-2">
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              fileRef.current?.click();
            }}
            disabled={phase === 'reading'}
            aria-label="Choose a photo"
            title="Choose a photo"
            className="glass-btn flex h-12 w-12 items-center justify-center rounded-2xl text-zinc-200 active:scale-95 disabled:opacity-40"
          >
            <ImageUp className="h-5 w-5" />
          </button>
          {phase === 'failed' ? (
            <button
              type="button"
              onClick={reset}
              className="glass-accent-violet flex h-12 items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold text-white active:scale-[0.98]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Try Again</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={capture}
              disabled={camera.status !== 'live' || phase === 'reading'}
              aria-label="Capture label"
              className="glass-accent-violet flex h-12 items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold text-white active:scale-[0.98] disabled:opacity-40"
            >
              <Aperture className="h-4.5 w-4.5" />
              <span>Capture</span>
            </button>
          )}
          <span aria-hidden="true" />
        </div>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void pickFile(e)} />
      </div>
    </BottomSheet>
  );
}
