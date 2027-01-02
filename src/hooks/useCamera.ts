import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Capacitor } from '@capacitor/core';
import { SHEET_EXIT_MS } from '@/core/motion';
import { capabilitiesOf, openCamera } from './openCamera';
import { steadyExposure, type SteadyExposure } from './steadyExposure';
import { native } from '@/native';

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
  /** The front camera shows a mirror picture, as people expect */
  mirrored: boolean;
  retry: () => void;
}

interface UseCameraOptions {
  active: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  /** Zoom applied when the camera starts (1 to 3) */
  defaultZoom?: number;
  /** localStorage key remembering the user's last zoom choice */
  zoomStorageKey?: string;
  quality?: 'fast' | 'sharp';
  facing?: 'environment' | 'user';
}

/** The last picture stays while the sheet slides away; only then the camera stops */
const RELEASE_MS = SHEET_EXIT_MS + 40;

// Camera settings newer than the bundled DOM typings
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
  quality = 'sharp',
  facing = 'environment',
}: UseCameraOptions): CameraController {
  const [status, setStatus] = useState<CameraStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoomState] = useState(() => clampZoom(readStoredZoom(zoomStorageKey) ?? defaultZoom));
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const steadyRef = useRef<SteadyExposure | null>(null);
  const activeRef = useRef(active);
  activeRef.current = active;
  // Android stops the camera when the screen locks or the app goes to the background
  const [awake, setAwake] = useState(() => document.visibilityState !== 'hidden');
  useEffect(() => {
    const onChange = () => {
      const visible = document.visibilityState !== 'hidden';
      // At once, not with the next render: the page freezes before that, and shows this on return
      if (!visible && videoRef.current) videoRef.current.style.visibility = 'hidden';
      setAwake(visible);
    };
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, [videoRef]);

  useEffect(() => {
    if (!active || !awake) {
      const idle = window.setTimeout(() => setStatus('idle'), active ? 0 : RELEASE_MS);
      return () => window.clearTimeout(idle);
    }
    let alive = true;
    let stream: MediaStream | null = null;
    let retriesLeft = 3;
    let watchdog = 0;
    let torchCheck = 0;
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
        stream = await openCamera(facing, quality);
        const video = videoRef.current;
        if (!alive || !video) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const track = stream.getVideoTracks()[0] ?? null;
        const steady = track ? steadyExposure(track, facing, quality) : null;
        steadyRef.current = steady;
        video.srcObject = stream;
        // Show the picture only from its first new frame, never a leftover one. Ask before it plays:
        // afterwards the first frame is gone, and the next one takes a while in a dark room.
        const firstFrame = new Promise<void>((done) => {
          // Old browsers only know that it plays
          if (!HTMLVideoElement.prototype.requestVideoFrameCallback) return done();
          video.requestVideoFrameCallback(() => done());
          window.setTimeout(done, 1500);
        });
        await video.play();
        await firstFrame;
        await steady?.follow(video);
        if (!alive) return;

        trackRef.current = track;
        setTorchOn(false);
        setTorchSupported(Boolean(capabilitiesOf(track).torch));
        video.style.visibility = '';
        setStatus('live');
        native()?.mark?.(`camera live ${video.videoWidth}`);
        // The picture is on screen; focus and flashlight follow without holding it back
        if (
          capabilitiesOf(track).focusMode?.includes('continuous') &&
          (track?.getSettings() as { focusMode?: string }).focusMode !== 'continuous'
        ) {
          const focus: ExtConstraintSet = { focusMode: 'continuous' };
          void track?.applyConstraints({ advanced: [focus] } as MediaTrackConstraints).catch(() => undefined);
        }
        // Some phones report the flashlight only a moment after the first picture
        torchCheck = window.setTimeout(() => {
          if (alive) setTorchSupported(Boolean(capabilitiesOf(track).torch));
        }, 900);
        // A frozen picture after unlocking gives no event: restart when frames stop coming
        let seen = -1;
        let still = 0;
        watchdog = window.setInterval(() => {
          // A new exposure can hold the picture for a second: that is not a frozen camera
          still = video.currentTime === seen ? still + 1 : 0;
          if (track?.readyState === 'ended' || still >= 2) setRetryTick((n) => n + 1);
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

    void start();

    return () => {
      alive = false;
      window.clearTimeout(retryTimer);
      window.clearTimeout(torchCheck);
      steadyRef.current?.stop();
      steadyRef.current = null;
      window.clearInterval(watchdog);
      void wakeLock?.release();
      trackRef.current = null;
      const video = videoRef.current;
      const closing = stream;
      const release = () => {
        closing?.getTracks().forEach((t) => t.stop());
        if (video && video.srcObject === closing) video.srcObject = null;
      };
      if (activeRef.current || document.visibilityState === 'hidden') return release();
      video?.pause();
      window.setTimeout(release, RELEASE_MS);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, awake, retryTick, facing]);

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
      if (steadyRef.current) {
        steadyRef.current.setTorch(next);
        return next;
      }
      void trackRef.current
        ?.applyConstraints({ advanced: [{ torch: next } as ExtConstraintSet] } as MediaTrackConstraints)
        .catch(() => undefined);
      return next;
    });
  }, []);

  const retry = useCallback(() => setRetryTick((n) => n + 1), []);

  return { status, error, zoom, setZoom, torchSupported, torchOn, toggleTorch, mirrored: facing === 'user', retry };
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

/** The framed part of the picture at the camera's own resolution, or null while it has none. */
export function captureFrame(video: HTMLVideoElement | null, zoom: number): HTMLCanvasElement | null {
  if (!video?.videoWidth || !video.clientHeight) return null;
  const aspect = video.clientWidth / video.clientHeight;
  const { sx, sy, sw, sh } = visibleVideoRect(video.videoWidth, video.videoHeight, aspect, zoom);
  const frame = document.createElement('canvas');
  frame.width = Math.round(sw);
  frame.height = Math.round(sh);
  const ctx = frame.getContext('2d');
  // As bright as on the screen
  if (ctx && video.style.filter) ctx.filter = video.style.filter;
  ctx?.drawImage(video, sx, sy, sw, sh, 0, 0, frame.width, frame.height);
  return frame;
}
