import { native } from '@/native';

export type Facing = 'environment' | 'user';
export type Quality = 'fast' | 'sharp';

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

/** "camera 0" on Android; the names stay hidden until the user allows a camera */
const findMain = async () =>
  (await navigator.mediaDevices.enumerateDevices()).find((d) => d.kind === 'videoinput' && /\b0, facing back/.test(d.label));

const pause = (ms: number) => new Promise((done) => window.setTimeout(done, ms));

/**
 * Android can offer the ultra-wide camera first, which has no autofocus and no flashlight. Names
 * show as soon as a camera is allowed. So a hidden frame asks for any camera and goes away in the
 * moment the app allows it (`joule-camera-allowed`), before that camera really starts.
 */
async function learnNames(): Promise<void> {
  // In a browser it could ask the user twice
  if (!native() || (await findMain())) return;
  const frame = document.createElement('iframe');
  frame.hidden = true;
  document.body.append(frame);
  try {
    const allowed = new Promise((done) => window.addEventListener('joule-camera-allowed', done, { once: true }));
    const asked = frame.contentWindow?.navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'environment' } });
    if (!asked) return;
    const settled = asked.then(stopAll, () => undefined);
    await Promise.race([allowed, settled]);
    frame.remove();
    // The names follow in a moment; a phone that names its cameras differently never has a match
    for (let tries = 0; tries < 25 && !(await findMain()); tries++) await pause(8);
  } finally {
    frame.remove();
  }
}

async function openBack(quality: Quality): Promise<MediaStream> {
  const size = SIZES[quality];
  if (!mainCamera) {
    await learnNames().catch(() => undefined);
    mainCamera = (await findMain())?.deviceId ?? null;
  }
  if (mainCamera) {
    for (let tries = 0; ; tries++) {
      try {
        return await request({ deviceId: { exact: mainCamera } }, size);
      } catch (err) {
        const name = err instanceof DOMException ? err.name : '';
        // The camera that was stopped halfway can hold this one for a moment
        if (name === 'NotReadableError' && tries < 8) await pause(60);
        else if (name === 'OverconstrainedError') break;
        else throw err;
      }
    }
    mainCamera = null;
  }
  const stream = await request({ facingMode: { ideal: 'environment' } }, size);
  const current = stream.getVideoTracks()[0]?.getSettings().deviceId;
  mainCamera = (await findMain())?.deviceId ?? current ?? null;
  if (!mainCamera || mainCamera === current) return stream;
  stopAll(stream);
  return request({ deviceId: { exact: mainCamera } }, size);
}

/** The first list of cameras takes a third of a second. It opens none of them, so get it in advance. */
export function prepareCamera(): void {
  if (native()) void findMain().catch(() => undefined);
}

let early: Promise<MediaStream> | null = null;

/** Opens the back camera before its screen exists: the barcode shortcut calls it first of all. */
export function openCameraEarly(): void {
  if (early || !navigator.mediaDevices?.getUserMedia) return;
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
