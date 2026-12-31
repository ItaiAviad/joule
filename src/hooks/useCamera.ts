import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Capacitor } from '@capacitor/core';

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

/** The browser's saved answer for this site; null where it cannot be asked */
async function cameraPermission(): Promise<PermissionStatus | null> {
  try {
    return await navigator.permissions.query({ name: 'camera' as PermissionName });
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
  // Android stops the camera when the screen locks or the app goes to the background
  const [awake, setAwake] = useState(() => document.visibilityState !== 'hidden');
  useEffect(() => {
    const onChange = () => setAwake(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  useEffect(() => {
    if (!active || !awake) {
      setStatus('idle');
      return;
    }
    let alive = true;
    let stream: MediaStream | null = null;
    let retriesLeft = 3;
    let watchdog = 0;
    let retryTimer = 0;
    let wakeLock: { release: () => Promise<void> } | null = null;

    const start = async () => {
      setError(null);
      setStatus('starting');
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(window.isSecureContext ? 'This device has no camera access.' : 'The camera needs an https address.');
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
            frameRate: { ideal: 30 },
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
        if (!alive) return;
        setStatus('live');
        // A frozen picture after unlocking gives no event: restart when frames stop coming
        let seen = -1;
        watchdog = window.setInterval(() => {
          if (track?.readyState === 'ended' || video.currentTime === seen) setRetryTick((n) => n + 1);
          seen = video.currentTime;
        }, 1500);
        const lock = await (
          navigator as Navigator & {
            wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
          }
        ).wakeLock
          ?.request('screen')
          .catch(() => null);
        if (alive) wakeLock = lock ?? null;
        else void lock?.release();
      } catch (err) {
        if (!alive) return;
        const name = err instanceof DOMException ? err.name : '';
        // Right after unlocking, the phone can still be releasing the camera
        if (retriesLeft > 0 && name !== 'NotAllowedError' && name !== 'NotFoundError') {
          retriesLeft -= 1;
          stream?.getTracks().forEach((t) => t.stop());
          retryTimer = window.setTimeout(() => void start(), 400);
          return;
        }
        const permission = name === 'NotAllowedError' ? await cameraPermission() : null;
        if (!alive) return;
        setError(
          // After a block the browser never asks again, so say where to undo it
          permission?.state === 'denied' && !Capacitor.isNativePlatform()
            ? 'The browser blocks the camera. Click the icon beside the address and allow Camera.'
            : name === 'NotAllowedError' || name === 'SecurityError'
              ? 'Camera access is blocked. Allow it to scan.'
              : name === 'NotFoundError' || name === 'OverconstrainedError'
                ? 'No camera found.'
                : 'The camera did not start.'
        );
        setStatus('error');
        // Start by itself as soon as the user allows it
        if (permission) {
          permission.onchange = () => {
            permission.onchange = null;
            if (alive) setRetryTick((n) => n + 1);
          };
        }
      }
    };

    // "Try again" asks at once; only the first start waits for the sheet to arrive
    const timer = window.setTimeout(
      () => {
        if (alive) void start();
      },
      retryTick > 0 ? 0 : startDelayMs
    );

    return () => {
      alive = false;
      window.clearTimeout(timer);
      window.clearTimeout(retryTimer);
      window.clearInterval(watchdog);
      void wakeLock?.release();
      trackRef.current = null;
      stream?.getTracks().forEach((t) => t.stop());
      const video = videoRef.current;
      if (video) video.srcObject = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, awake, retryTick]);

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
