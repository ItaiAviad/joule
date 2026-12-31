import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

export type CameraStatus = 'idle' | 'starting' | 'live' | 'error';

/** Zoom presets offered by the viewport */
export const ZOOM_STEPS = [1, 1.5, 2, 3];
const ZOOM_MAX = 3;

export interface CameraController {
  status: CameraStatus;
  error: string | null;
  /** Preview magnification (1 = the camera's full view) */
  zoom: number;
  setZoom: (value: number) => void;
  torchSupported: boolean;
  torchOn: boolean;
  toggleTorch: () => void;
  retry: () => void;
}

interface UseCameraOptions {
  active: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  /** Zoom applied when the camera starts (1 to 3) */
  defaultZoom?: number;
  /** localStorage key remembering the user's last zoom choice */
  zoomStorageKey?: string;
  /** Delay before opening the stream so a sheet's slide-in animation never stalls */
  startDelayMs?: number;
}

// Camera capabilities newer than the bundled DOM typings
type ExtCapabilities = MediaTrackCapabilities & {
  torch?: boolean;
  focusMode?: string[];
};
type ExtConstraintSet = MediaTrackConstraintSet & {
  torch?: boolean;
  focusMode?: string;
};

const clampZoom = (value: number) => Math.min(ZOOM_MAX, Math.max(1, value));

function readStoredZoom(key: string | undefined): number | null {
  if (!key) return null;
  try {
    const v = Number(localStorage.getItem(key));
    return Number.isFinite(v) && v >= 1 ? v : null;
  } catch {
    return null;
  }
}

/**
 * Rear-camera stream tuned for close-up scanning: high resolution, continuous
 * autofocus, a slight default zoom (so the phone can stay beyond its minimum
 * focus distance) and torch control. Zoom always magnifies the preview and never
 * drives the camera: hardware zoom can change the field of view between steps
 * on some phones, which made 1.5x look wider than 1x.
 */
export function useCamera({
  active,
  videoRef,
  defaultZoom = 1.5,
  zoomStorageKey,
  startDelayMs = 220,
}: UseCameraOptions): CameraController {
  const [status, setStatus] = useState<CameraStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoomState] = useState(() => clampZoom(readStoredZoom(zoomStorageKey) ?? defaultZoom));
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const trackRef = useRef<MediaStreamTrack | null>(null);

  useEffect(() => {
    if (!active) {
      setStatus('idle');
      return;
    }
    let alive = true;
    let stream: MediaStream | null = null;

    const start = async () => {
      setError(null);
      setStatus('starting');
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('This device has no camera access.');
        setStatus('error');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            // Enough pixels to resolve dense barcodes and small label print when zoomed
            width: { ideal: 2560 },
            height: { ideal: 1440 },
          },
        });
        const video = videoRef.current;
        if (!alive || !video) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        video.srcObject = stream;
        await video.play();

        const track = stream.getVideoTracks()[0] ?? null;
        trackRef.current = track;
        const caps = (track?.getCapabilities?.() ?? {}) as ExtCapabilities;
        const advanced: ExtConstraintSet[] = [];
        if (caps.focusMode?.includes('continuous')) advanced.push({ focusMode: 'continuous' });
        setTorchSupported(Boolean(caps.torch));
        setTorchOn(false);
        if (track && advanced.length > 0) {
          await track.applyConstraints({ advanced } as MediaTrackConstraints).catch(() => undefined);
        }
        if (alive) setStatus('live');
      } catch (err) {
        if (!alive) return;
        const name = err instanceof DOMException ? err.name : '';
        setError(
          name === 'NotAllowedError' || name === 'SecurityError'
            ? 'Camera access is blocked. Allow it to scan.'
            : name === 'NotFoundError' || name === 'OverconstrainedError'
              ? 'No camera found.'
              : 'The camera did not start.'
        );
        setStatus('error');
      }
    };

    const timer = window.setTimeout(() => {
      if (alive) void start();
    }, startDelayMs);

    return () => {
      alive = false;
      window.clearTimeout(timer);
      trackRef.current = null;
      stream?.getTracks().forEach((t) => t.stop());
      const video = videoRef.current;
      if (video) video.srcObject = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, retryTick]);

  const setZoom = useCallback(
    (value: number) => {
      const next = clampZoom(value);
      setZoomState(next);
      if (!zoomStorageKey) return;
      try {
        localStorage.setItem(zoomStorageKey, String(next));
      } catch {
        // ignore storage errors
      }
    },
    [zoomStorageKey]
  );

  const toggleTorch = useCallback(() => {
    setTorchOn((on) => {
      const next = !on;
      void trackRef.current
        ?.applyConstraints({ advanced: [{ torch: next } as ExtConstraintSet] } as MediaTrackConstraints)
        .catch(() => undefined);
      return next;
    });
  }, []);

  const retry = useCallback(() => setRetryTick((n) => n + 1), []);

  return { status, error, zoom, setZoom, torchSupported, torchOn, toggleTorch, retry };
}

/**
 * Source rectangle of the video frame that is actually visible in an
 * `object-cover` viewport at a given zoom. Used to capture exactly
 * what the user framed.
 */
export function visibleVideoRect(
  videoWidth: number,
  videoHeight: number,
  viewportAspect: number,
  zoom: number
): { sx: number; sy: number; sw: number; sh: number } {
  let sw = videoWidth;
  let sh = videoHeight;
  if (videoWidth / videoHeight > viewportAspect) sw = videoHeight * viewportAspect;
  else sh = videoWidth / viewportAspect;
  const z = Math.max(1, zoom);
  sw /= z;
  sh /= z;
  return { sx: (videoWidth - sw) / 2, sy: (videoHeight - sh) / 2, sw, sh };
}
