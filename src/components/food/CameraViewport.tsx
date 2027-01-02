import type { ReactNode, RefObject } from 'react';
import { Camera, Flashlight, FlashlightOff } from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import { Segmented } from '@/components/ui/Segmented';
import { haptics } from '@/core/haptics';
import { ZOOM_STEPS, type CameraController } from '@/hooks/useCamera';

const ZOOM_OPTIONS = ZOOM_STEPS.map((z) => ({ id: z, label: `${z}×` }));

export type CameraFrame = 'barcode' | 'label';

interface CameraViewportProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  camera: CameraController;
  /** Guide drawn over the live preview; a photo has none */
  frame?: CameraFrame;
  /** Short instruction pill shown while live */
  hint?: ReactNode;
  /** Shown instead of the hint while the camera is warming up */
  idleLabel?: string;
  /** Extra overlay content (e.g. frozen capture, progress) */
  children?: ReactNode;
}

/** Four corner brackets: reads as a viewfinder without boxing the subject in. */
function CornerFrame({ className }: { className: string }) {
  const corner = 'absolute h-5 w-5 border-accent-pale';
  return (
    <div className={`relative ${className}`}>
      <span className={`${corner} top-0 left-0 rounded-tl-xl border-t-2 border-l-2`} />
      <span className={`${corner} top-0 right-0 rounded-tr-xl border-t-2 border-r-2`} />
      <span className={`${corner} bottom-0 left-0 rounded-bl-xl border-b-2 border-l-2`} />
      <span className={`${corner} right-0 bottom-0 rounded-br-xl border-r-2 border-b-2`} />
    </div>
  );
}

/**
 * The camera picture of every `CameraSheet`: live preview, calm dark placeholder while the camera
 * starts, corner-bracket guide, zoom selector and flashlight. It fills its parent.
 */
export function CameraViewport({
  videoRef,
  camera,
  frame,
  hint,
  idleLabel = 'Starting camera',
  children,
}: CameraViewportProps) {
  const live = camera.status === 'live';
  const failed = camera.status === 'error';
  const frameCls = frame === 'barcode' ? 'aspect-[3/2] w-[82%]' : 'mb-10 h-[80%] w-[88%]';

  return (
    <div className="camera-stage relative h-full w-full overflow-hidden rounded-2xl">
      <video
        ref={videoRef}
        playsInline
        muted
        style={{ transform: `scale(${camera.mirrored ? -camera.zoom : camera.zoom}, ${camera.zoom})` }}
        // Hidden at once when it stops, so neither an old frame nor the browser's empty player shows
        className={`h-full w-full object-cover ease-[cubic-bezier(0.32,0.72,0,1)] ${
          live ? 'opacity-100 transition-[opacity,transform] duration-200' : 'invisible opacity-0'
        }`}
      />

      {/* Guide frame: dim outside, corner brackets, scan line for barcodes */}
      {!failed && frame && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            className={`${frameCls} relative rounded-xl ${
              live ? (frame === 'barcode' ? 'shadow-[0_0_0_999px_rgba(10,12,20,0.5)]' : 'shadow-[0_0_0_999px_rgba(10,12,20,0.3)]') : ''
            }`}
          >
            <CornerFrame className={`h-full w-full ${live ? 'opacity-100' : 'opacity-40'}`} />
            {live && frame === 'barcode' && (
              <span className="camera-scanline absolute inset-x-3 top-1/2 h-px bg-gradient-to-r from-transparent via-accent-pale to-transparent" />
            )}
          </div>
        </div>
      )}

      {/* Warm-up placeholder, there from the first moment; it fades as the picture appears */}
      {!failed && (
        <div
          aria-hidden={live}
          className={`pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2.5 ${
            live ? 'opacity-0 transition-opacity duration-200' : ''
          }`}
        >
          {/* Moves only while the camera starts: a hidden animation would keep the phone busy all day */}
          <div
            className={`flex h-11 w-11 items-center justify-center rounded-2xl bg-white/[0.06] text-accent-pale ring-1 ring-white/10 ${
              camera.status === 'starting' ? 'camera-pulse' : ''
            }`}
          >
            <Camera className="h-5 w-5" />
          </div>
          <span className="text-[0.74rem] font-medium tracking-wide text-zinc-400">{idleLabel}</span>
        </div>
      )}

      {/* Permission / hardware error: the whole stage is the retry target */}
      {failed && (
        <button
          type="button"
          onClick={() => {
            haptics.tap();
            camera.retry();
          }}
          className="absolute inset-0 flex w-full flex-col items-center justify-center gap-3 p-6 text-center active:scale-[0.99]"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/[0.06] text-accent-pale ring-1 ring-white/10">
            <Camera className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-white">Camera unavailable</p>
            <p className="mx-auto max-w-[240px] text-xs leading-relaxed text-zinc-400">
              {camera.error}
            </p>
          </div>
          <span className="glass-btn rounded-xl px-3.5 py-1.5 text-xs font-medium text-white">
            Try again
          </span>
        </button>
      )}

      {children}

      {/* Live controls: hint pill, zoom chips, torch */}
      {live && (
        <>
          {/* No blur over a live picture: it would be made again for every frame */}
          {hint && (
            <div className="pointer-events-none absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-[#1d2231]/90 px-3 py-1 text-[0.72rem] font-medium whitespace-nowrap text-zinc-200">
              {hint}
            </div>
          )}
          {/* Zoom sits in the center, the flashlight on the right */}
          <div className="absolute inset-x-3 bottom-3 grid grid-cols-[1fr_auto_1fr] items-center">
            <div className="col-start-2 w-44 rounded-xl bg-[#1d2231]/90">
              <Segmented
                label="Zoom"
                size="sm"
                options={ZOOM_OPTIONS}
                value={ZOOM_STEPS.find((z) => Math.abs(camera.zoom - z) < 0.05) ?? 1}
                onChange={camera.setZoom}
              />
            </div>
            {camera.torchSupported && (
              <div className="justify-self-end rounded-xl bg-[#1d2231]/90">
                <IconButton
                  icon={camera.torchOn ? <Flashlight className="h-5 w-5" /> : <FlashlightOff className="h-5 w-5" />}
                  label={camera.torchOn ? 'Turn flashlight off' : 'Turn flashlight on'}
                  size="md"
                  active={camera.torchOn}
                  onClick={() => {
                    haptics.tap();
                    camera.toggleTorch();
                  }}
                />
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
