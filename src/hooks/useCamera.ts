import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

export type CameraStatus = 'idle' | 'starting' | 'live' | 'error';

export interface CameraZoom {
  /** Current zoom factor (1 = no zoom) */
  value: number;
  min: number;
  max: number;
  /** `optical` drives the camera itself; `digital` magnifies the preview only */
  mode: 'optical' | 'digital';
}

export interface CameraController {
  status: CameraStatus;
  error: string | null;
  zoom: CameraZoom;
  setZoom: (value: number) => void;
  torchSupported: boolean;
  torchOn: boolean;
  toggleTorch: () => void;
  retry: () => void;
}

interface UseCameraOptions {
  active: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  /** Zoom applied when the camera starts (clamped to what the device supports) */
  defaultZoom?: number;
  /** localStorage key remembering the user's last zoom choice */
  zoomStorageKey?: string;
  /** Delay before opening the stream so a sheet's slide-in animation never stalls */
  startDelayMs?: number;
}

// Camera capabilities newer than the bundled DOM typings
type ExtCapabilities = MediaTrackCapabilities & {
  zoom?: { min: number; max: number; step?: number };
  torch?: boolean;
  focusMode?: string[];
};
type ExtConstraintSet = MediaTrackConstraintSet & {
  zoom?: number;
  torch?: boolean;
  focusMode?: string;
};

const DIGITAL_MAX = 3;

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
 * focus distance) and torch control. Falls back to digital preview zoom when
 * the device camera exposes no zoom capability.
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
  const [zoom, setZoomState] = useState<CameraZoom>({
    value: 1,
    min: 1,
    max: DIGITAL_MAX,
    mode: 'digital',
  });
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
        setError('Camera is not available on this device.');
        setStatus('error');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            // Enough pixels to resolve dense barcodes and small label print
            width: { ideal: 1920 },
            height: { ideal: 1080 },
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

        const wanted = readStoredZoom(zoomStorageKey) ?? defaultZoom;
        if (caps.zoom && caps.zoom.max > caps.zoom.min) {
          const min = Math.max(1, caps.zoom.min);
          const max = caps.zoom.max;
          const value = Math.min(max, Math.max(min, wanted));
          advanced.push({ zoom: value });
          setZoomState({ value, min, max, mode: 'optical' });
        } else {
          setZoomState({
            value: Math.min(DIGITAL_MAX, Math.max(1, wanted)),
            min: 1,
            max: DIGITAL_MAX,
            mode: 'digital',
          });
        }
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
              ? 'No camera was found on this device.'
              : 'The camera could not be started.'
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
      setZoomState((prev) => {
        const next = Math.min(prev.max, Math.max(prev.min, value));
        if (prev.mode === 'optical') {
          void trackRef.current
            ?.applyConstraints({ advanced: [{ zoom: next } as ExtConstraintSet] } as MediaTrackConstraints)
            .catch(() => undefined);
        }
        if (zoomStorageKey) {
          try {
            localStorage.setItem(zoomStorageKey, String(next));
          } catch {
            // ignore storage errors
          }
        }
        return { ...prev, value: next };
      });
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
 * `object-cover` viewport at a given digital zoom. Used to capture exactly
 * what the user framed.
 */
export function visibleVideoRect(
  videoWidth: number,
  videoHeight: number,
  viewportAspect: number,
  digitalZoom: number
): { sx: number; sy: number; sw: number; sh: number } {
  let sw = videoWidth;
  let sh = videoHeight;
  if (videoWidth / videoHeight > viewportAspect) sw = videoHeight * viewportAspect;
  else sh = videoWidth / viewportAspect;
  const z = Math.max(1, digitalZoom);
  sw /= z;
  sh /= z;
  return { sx: (videoWidth - sw) / 2, sy: (videoHeight - sh) / 2, sw, sh };
}
