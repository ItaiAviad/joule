type Facing = 'environment' | 'user';
type Quality = 'fast' | 'sharp';

/** `fast` opens sooner and is enough for a barcode; `sharp` is for small print and photos */
const SIZES = { fast: [1920, 1080], sharp: [2560, 1440] } as const;

// Camera capabilities newer than the bundled DOM typings
type Range = { min: number; max: number };
export type CameraCapabilities = MediaTrackCapabilities & {
  torch?: boolean;
  focusMode?: string[];
  exposureMode?: string[];
  exposureTime?: Range;
  iso?: Range;
};
export const capabilitiesOf = (track: MediaStreamTrack | null | undefined): CameraCapabilities =>
  track?.getCapabilities?.() ?? {};

/** Known until the page reloads; the browser gives its cameras new names each time */
let mainCamera: string | null = null;

const request = (video: MediaTrackConstraints, [width, height]: readonly [number, number]) =>
  navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { ...video, width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: 30 } },
  });

const stopAll = (stream: MediaStream) => stream.getTracks().forEach((t) => t.stop());

/**
 * Android can offer the ultra-wide camera first, which has no autofocus and no flashlight. The main
 * one is "camera 0", but the names stay hidden until a camera opened once. So the first time it can
 * open both. To ask for the largest picture finds the main one sooner, but that picture stays slow.
 */
async function openBack(quality: Quality): Promise<MediaStream> {
  const size = SIZES[quality];
  if (mainCamera) {
    try {
      return await request({ deviceId: { exact: mainCamera } }, size);
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'OverconstrainedError')) throw err;
      mainCamera = null;
    }
  }
  const stream = await request({ facingMode: { ideal: 'environment' } }, size);
  const current = stream.getVideoTracks()[0]?.getSettings().deviceId ?? null;
  const main = (await navigator.mediaDevices.enumerateDevices()).find(
    (d) => d.kind === 'videoinput' && /\b0, facing back/.test(d.label)
  );
  mainCamera = main?.deviceId ?? current;
  if (!main || main.deviceId === current) return stream;
  stopAll(stream);
  return request({ deviceId: { exact: main.deviceId } }, size);
}

let early: Promise<MediaStream> | null = null;

/** Opens the back camera before its screen exists: the barcode shortcut calls it as the app starts. */
export function openCameraEarly(): void {
  if (!navigator.mediaDevices?.getUserMedia) return;
  const opening = openBack('fast');
  early = opening;
  opening.catch(() => undefined);
  // Nobody came for it
  window.setTimeout(() => {
    if (early !== opening) return;
    early = null;
    void opening.then(stopAll, () => undefined);
  }, 6000);
}

export async function openCamera(facing: Facing, quality: Quality): Promise<MediaStream> {
  if (facing === 'user') return request({ facingMode: { ideal: 'user' } }, SIZES[quality]);
  const opening = early;
  early = null;
  if (opening) {
    const stream = await opening.catch(() => null);
    if (stream?.getVideoTracks()[0]?.readyState === 'live') return stream;
  }
  return openBack(quality);
}
