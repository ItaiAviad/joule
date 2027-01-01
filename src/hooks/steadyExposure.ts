import { capabilitiesOf } from './openCamera';

type Exposure = MediaTrackConstraintSet & {
  exposureMode?: 'continuous' | 'manual';
  /** In units of 0.1 ms */
  exposureTime?: number;
  iso?: number;
  torch?: boolean;
};

const CHECK_MS = 500;
/** One thirtieth of a second */
const FRAME = 330;
const BRIGHTEN = 'brightness(1.8)';

/**
 * In a dim room a phone exposes each picture so long that only about 10 of them fit in a second:
 * the preview lags and bars blur. This limits the exposure to one frame and takes a higher
 * sensitivity instead, and lets go as soon as there is light. Returns its own stop function.
 */
export function steadyExposure(video: HTMLVideoElement, track: MediaStreamTrack, torchOn: () => boolean): () => void {
  const caps = capabilitiesOf(track);
  const maxIso = caps.iso?.max;
  if (!caps.exposureMode?.includes('manual') || !maxIso || (caps.exposureTime?.max ?? 0) < FRAME) return () => undefined;

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 12;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const brightness = () => {
    if (!ctx) return 255;
    ctx.drawImage(video, 0, 0, 12, 12);
    const { data } = ctx.getImageData(0, 0, 12, 12);
    let sum = 0;
    for (let i = 1; i < data.length; i += 4) sum += data[i]!;
    return sum / 144;
  };
  const apply = (set: Exposure) => void track.applyConstraints({ advanced: [set] }).catch(() => undefined);

  let manual = false;
  let slow = 0;
  let wait = 0;
  let frames = video.getVideoPlaybackQuality().totalVideoFrames;
  let at = performance.now();
  // The large first picture has fewer frames also in good light
  const enough = video.videoWidth * video.videoHeight > 6e6 ? 13 : 21;

  const timer = window.setInterval(() => {
    const now = performance.now();
    const total = video.getVideoPlaybackQuality().totalVideoFrames;
    const fps = ((total - frames) * 1000) / (now - at);
    frames = total;
    at = now;
    if (manual) {
      if (!torchOn() && brightness() < 115) return;
      manual = false;
      wait = 6;
      video.style.filter = '';
      apply({ exposureMode: 'continuous', torch: torchOn() });
      return;
    }
    if (wait > 0) {
      wait -= 1;
      return;
    }
    slow = fps > 0 && fps < enough && !torchOn() ? slow + 1 : 0;
    if (slow < 2) return;
    slow = 0;
    manual = true;
    video.style.filter = BRIGHTEN;
    apply({ exposureMode: 'manual', exposureTime: FRAME, iso: maxIso });
  }, CHECK_MS);

  return () => {
    window.clearInterval(timer);
    video.style.filter = '';
  };
}
