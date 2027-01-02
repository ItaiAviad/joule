import { capabilitiesOf, type Facing, type Quality } from './openCamera';
import { CLEAN_ISO, FINE_ISO, nextGain, splitGain, TARGET_LIGHT } from '@/core/exposure';

type Exposure = MediaTrackConstraintSet & {
  exposureMode?: 'manual';
  exposureTime?: number;
  iso?: number;
  torch?: boolean;
};

export interface SteadyExposure {
  /** Follows the light from now on. Ends when the picture is good enough to show. */
  follow: (video: HTMLVideoElement) => Promise<void>;
  setTorch: (on: boolean) => void;
  stop: () => void;
}

const STORE = 'joule:cameraGain';
/** A new exposure shows in the picture after this time */
const SETTLE_MS = 260;
const CHECK_MS = 600;
const SIDE = 12;

/** The light of the last scan, without and with the flashlight: the next one starts from it */
const lastLight = (key: string) => Number(localStorage.getItem(key)) || 120_000;
const remembered = { off: lastLight(STORE), on: 40_000, front: lastLight(`${STORE}Front`) };

/**
 * The phone's own exposure gives each picture so much time in a room that only 10 to 25 of them fit
 * in a second, and it searches again after each start and each change of the flashlight. This sets
 * the exposure itself: never longer than one picture, so the preview has one speed from its first
 * moment. Call it before the video plays. Null where the phone does not allow it.
 */
export function steadyExposure(track: MediaStreamTrack, facing: Facing, quality: Quality): SteadyExposure | null {
  const caps = capabilitiesOf(track);
  const iso = caps.iso;
  const time = caps.exposureTime;
  if (!caps.exposureMode?.includes('manual') || !iso?.max || !time || time.max < 300) return null;

  const limits = { isoMin: Math.max(1, iso.min), isoMax: iso.max, timeMin: time.min };
  // A barcode needs a sharp picture first; a photo needs one without grain
  const cleanIso = quality === 'fast' ? CLEAN_ISO : FINE_ISO;
  const dark = facing === 'user' ? 'front' : 'off';
  let torch = false;
  let gain = remembered[dark];
  let running = true;
  let failed = false;
  let timer = 0;
  let video: HTMLVideoElement | null = null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const apply = () => {
    const set: Exposure = { exposureMode: 'manual', ...splitGain(gain, limits, cleanIso) };
    // A camera without a flashlight would refuse the whole set
    if (caps.torch) set.torch = torch;
    return track.applyConstraints({ advanced: [set] }).catch(() => {
      failed = true;
    });
  };

  /** Average light of the picture, 0 to 255. The browser makes the small copy away from this thread. */
  const light = async (): Promise<number | null> => {
    if (!video?.videoWidth || !ctx) return null;
    try {
      const small = await createImageBitmap(video, { resizeWidth: SIDE, resizeHeight: SIDE });
      ctx.drawImage(small, 0, 0);
      small.close();
      const { data } = ctx.getImageData(0, 0, SIDE, SIDE);
      let sum = 0;
      for (let i = 1; i < data.length; i += 4) sum += data[i]!;
      return sum / (SIDE * SIDE);
    } catch {
      return null;
    }
  };

  /** True when the exposure changed */
  const correct = async (): Promise<boolean> => {
    const had = gain;
    const now = await light();
    // The flashlight changed in the meantime: this picture says nothing
    if (now === null || !running || had !== gain) return true;
    const next = nextGain(gain, now, limits);
    // More light than the camera can give: the screen adds the rest
    const lift = next.short ? Math.min(1.8, Math.round((TARGET_LIGHT / Math.max(1, now)) * 5) / 5) : 1;
    const filter = lift > 1 ? `brightness(${lift})` : '';
    if (video && video.style.filter !== filter) video.style.filter = filter;
    if (next.gain === gain) return false;
    gain = next.gain;
    remembered[torch ? 'on' : dark] = gain;
    await apply();
    return true;
  };

  const loop = async () => {
    if (!running || failed) return;
    const changed = await correct();
    if (running) timer = window.setTimeout(() => void loop(), changed ? SETTLE_MS : CHECK_MS);
  };

  void apply();

  return {
    follow: async (element) => {
      video = element;
      // The light is another than at the last scan: one correction before the picture shows
      const first = await light();
      if (first !== null && (first < 40 || first > 210) && (await correct())) {
        await new Promise((done) => window.setTimeout(done, SETTLE_MS));
      }
      if (running) timer = window.setTimeout(() => void loop(), SETTLE_MS);
    },
    setTorch: (on) => {
      torch = on;
      gain = remembered[on ? 'on' : dark];
      window.clearTimeout(timer);
      // If the flashlight is all that this phone refuses, the exposure still has its way
      void apply();
      timer = window.setTimeout(() => void loop(), SETTLE_MS);
    },
    stop: () => {
      running = false;
      window.clearTimeout(timer);
      if (video) video.style.filter = '';
      try {
        localStorage.setItem(dark === 'front' ? `${STORE}Front` : STORE, String(Math.round(remembered[dark])));
      } catch {
        // No storage: the next scan starts from the middle
      }
    },
  };
}
