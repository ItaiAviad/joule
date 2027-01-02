export interface ExposureLimits {
  isoMin: number;
  isoMax: number;
  /** In units of 0.1 ms, as the browser has it */
  timeMin: number;
}

/** Average light of a good picture, 0 to 255 */
export const TARGET_LIGHT = 122;
/** Closer than this to the target, nothing changes: the picture must not breathe */
const CALM = 18;
/** Lamps blink 100 times in a second. Full blinks give no dark bands; three of them fit in one picture. */
const TIMES = [100, 200, 300] as const;
const LONGEST = TIMES[2];
/** Above this the picture gets grainy, so a longer time comes first */
export const CLEAN_ISO = 500;
/** The same for photos and labels */
export const FINE_ISO = 160;

/** Gain = exposure time x sensitivity. Short times come first, because they keep moving bars sharp. */
export function splitGain(
  gain: number,
  { isoMin, isoMax, timeMin }: ExposureLimits,
  cleanIso = CLEAN_ISO
): { exposureTime: number; iso: number } {
  const exposureTime =
    gain < TIMES[0] * isoMin
      ? Math.max(timeMin, gain / isoMin)
      : (TIMES.find((t) => gain / t <= cleanIso) ?? LONGEST);
  return { exposureTime, iso: Math.round(Math.min(isoMax, Math.max(isoMin, gain / exposureTime))) };
}

/** The gain that brings the picture to the target; `short` when the camera has no more to give. */
export function nextGain(gain: number, light: number, limits: ExposureLimits): { gain: number; short: boolean } {
  const top = LONGEST * limits.isoMax;
  const bottom = limits.timeMin * limits.isoMin;
  const short = gain >= top && light < TARGET_LIGHT - CALM;
  if (Math.abs(light - TARGET_LIGHT) <= CALM || short) return { gain, short };
  // The picture answers to the gain with a curve, close to a square root
  const factor = Math.min(6, Math.max(1 / 6, (TARGET_LIGHT / Math.max(1, light)) ** 2));
  return { gain: Math.min(top, Math.max(bottom, gain * factor)), short: false };
}
