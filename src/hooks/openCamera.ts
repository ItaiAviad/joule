type Facing = 'environment' | 'user';
type Quality = 'fast' | 'sharp';

/** `fast` opens sooner and is enough for a barcode; `sharp` is for small print and photos */
const SIZES = { fast: [1920, 1080], sharp: [2560, 1440] } as const;
/** Width that only the main back camera of this phone has */
const WIDTH_KEY = 'joule:mainCameraWidth';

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
 * one is "camera 0", but the names stay hidden until a camera opened once. So the first time it
 * opens both and remembers how to ask for the right one directly.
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
  const width = Number(localStorage.getItem(WIDTH_KEY)) || 0;
  const stream = await request({ facingMode: { ideal: 'environment' } }, width ? [width, (width * 3) / 4] : size);
  const track = stream.getVideoTracks()[0];
  const current = track?.getSettings().deviceId ?? null;
  const main = (await navigator.mediaDevices.enumerateDevices()).find(
    (d) => d.kind === 'videoinput' && /\b0, facing back/.test(d.label)
  );
  mainCamera = main?.deviceId ?? current;
  if (!main || main.deviceId === current) return stream;

  const firstWidth = capabilitiesOf(track).width?.max ?? 0;
  stopAll(stream);
  const better = await request({ deviceId: { exact: main.deviceId } }, size);
  const mainWidth = capabilitiesOf(better.getVideoTracks()[0]).width?.max ?? 0;
  if (mainWidth > firstWidth) localStorage.setItem(WIDTH_KEY, String(mainWidth));
  return better;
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
