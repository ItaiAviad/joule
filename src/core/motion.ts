/**
 * Exit animation that continues a drag at the finger's speed. The easing curve's
 * initial slope equals the release velocity, so there is no visible jump when the
 * finger lifts; it then eases out over the remaining distance.
 */
export function flingExit(distancePx: number, velocityPxPerMs: number): { ms: number; easing: string } {
  const distance = Math.max(1, distancePx);
  const velocity = Math.max(0, velocityPxPerMs);
  const ms = Math.round(Math.min(300, Math.max(130, (distance * 1.7) / Math.max(0.01, velocity))));
  // Slope of cubic-bezier(x1, y1, ...) at t=0 is y1 / x1
  const x1 = 0.3;
  const y1 = Math.min(1, ((velocity * ms) / distance) * x1);
  return { ms, easing: `cubic-bezier(${x1}, ${y1.toFixed(3)}, 0.6, 1)` };
}

/** Smoothed drag velocity: one noisy touch sample must not decide the fling speed. */
export function smoothVelocity(previous: number, deltaPx: number, deltaMs: number): number {
  const sample = deltaPx / Math.max(1, deltaMs);
  return previous === 0 ? sample : previous * 0.4 + sample * 0.6;
}

/** How long a closing sheet needs to leave the screen */
export const SHEET_EXIT_MS = 170;

/** Run work that re-renders pages after the sheet that caused it is gone, so its exit stays smooth. */
export function afterSheetExit(work: () => void): void {
  setTimeout(work, SHEET_EXIT_MS);
}
