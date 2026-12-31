import type { ReactNode, RefObject } from 'react';
import { Camera, Flashlight, FlashlightOff } from 'lucide-react';
import { haptics } from '@/core/haptics';
import { ZOOM_STEPS, type CameraController } from '@/hooks/useCamera';

interface CameraViewportProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  camera: CameraController;
  /** Tailwind aspect class for the viewport box */
  aspectClass?: string;
  /** Guide frame drawn over the live preview */
  frame: 'barcode' | 'label';
  /** Short instruction pill shown while live */
  hint?: ReactNode;
  /** Shown instead of the hint while the camera is warming up */
  idleLabel?: string;
  /** Extra overlay content (e.g. frozen capture, progress) */
  children?: ReactNode;
}

/** Four corner brackets: reads as a viewfinder without boxing the subject in. */
function CornerFrame({ className }: { className: string }) {
  const corner = 'absolute h-5 w-5 border-[#C4B5FD]';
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
 * Shared scanner viewport for the barcode and nutrition-label scanners:
 * live preview, calm dark placeholder while the camera starts, corner-bracket
 * guide, iOS-style zoom selector and torch toggle.
 */
export function CameraViewport({
  videoRef,
  camera,
  aspectClass = 'aspect-[4/3]',
  frame,
  hint,
  idleLabel = 'Starting camera',
  children,
}: CameraViewportProps) {
  const live = camera.status === 'live';
  const failed = camera.status === 'error';
  const frameCls = frame === 'barcode' ? 'h-[44%] w-[72%]' : 'h-[82%] w-[80%]';

  return (
    <div className={`camera-stage relative w-full overflow-hidden rounded-2xl ${aspectClass}`}>
      <video
        ref={videoRef}
        playsInline
        muted
        style={{ transform: `scale(${camera.zoom})` }}
        className={`h-full w-full object-cover transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          live ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Guide frame: soft vignette outside, corner brackets, scan line for barcodes */}
      {!failed && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            className={`${frameCls} relative rounded-xl ${
              live ? 'shadow-[0_0_0_999px_rgba(10,12,20,0.42)]' : ''
            }`}
          >
            <CornerFrame className={`h-full w-full ${live ? 'opacity-100' : 'opacity-40'}`} />
            {live && frame === 'barcode' && (
              <span className="camera-scanline absolute inset-x-3 top-1/2 h-px bg-gradient-to-r from-transparent via-[#C4B5FD] to-transparent" />
            )}
          </div>
        </div>
      )}

      {/* Warm-up placeholder */}
      {!live && !failed && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2.5">
          <div className="camera-pulse flex h-11 w-11 items-center justify-center rounded-2xl bg-white/[0.06] text-[#C4B5FD] ring-1 ring-white/10">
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
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/[0.06] text-[#C4B5FD] ring-1 ring-white/10">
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
          {hint && (
            <div className="glass-floating pointer-events-none absolute top-2.5 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full px-3 py-1 text-[0.72rem] font-medium whitespace-nowrap text-zinc-200">
              {hint}
            </div>
          )}
          <div className="absolute inset-x-2.5 bottom-2.5 flex items-center justify-between">
            {/* iOS-style zoom selector: the active step grows and carries the × */}
            <div className="flex items-center gap-0.5 rounded-full bg-black/35 p-1 backdrop-blur-md">
              {ZOOM_STEPS.map((z) => {
                const active = Math.abs(camera.zoom - z) < 0.05;
                return (
                  <button
                    key={z}
                    type="button"
                    aria-label={`Zoom ${z}x`}
                    aria-pressed={active}
                    onClick={() => {
                      haptics.tap();
                      camera.setZoom(z);
                    }}
                    className="flex h-9 w-9 items-center justify-center active:scale-95"
                  >
                    <span
                      className={`tabular flex h-9 w-9 items-center justify-center rounded-full bg-black/45 text-[0.74rem] font-semibold transition-transform duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                        active ? 'scale-100 text-[#FCD34D]' : 'scale-[0.76] text-white'
                      }`}
                    >
                      {active ? `${z}×` : z}
                    </span>
                  </button>
                );
              })}
            </div>
            {camera.torchSupported && (
              <button
                type="button"
                aria-label={camera.torchOn ? 'Turn flashlight off' : 'Turn flashlight on'}
                aria-pressed={camera.torchOn}
                onClick={() => {
                  haptics.tap();
                  camera.toggleTorch();
                }}
                className={`glass-floating flex h-8 w-8 items-center justify-center rounded-full active:scale-95 ${
                  camera.torchOn ? 'text-[#FCD34D]' : 'text-zinc-300'
                }`}
              >
                {camera.torchOn ? (
                  <Flashlight className="h-4 w-4" />
                ) : (
                  <FlashlightOff className="h-4 w-4" />
                )}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
