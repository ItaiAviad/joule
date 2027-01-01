const EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
const BASE_MS = 260;

/** Longer ways take a little longer. Parts that move in one change must share one duration. */
export const glideMs = (distance: number) => Math.min(380, Math.max(BASE_MS, 220 + Math.abs(distance) * 0.7));

const running = new WeakMap<Element, Animation>();

/** Current transform of an element that still glides, so a second change continues from there */
export function glidingMatrix(el: Element): DOMMatrix | null {
  return running.get(el)?.playState === 'running' ? new DOMMatrix(getComputedStyle(el).transform) : null;
}

/**
 * The layout already changed: show the element at its old place and glide it to the new one.
 * Only a transform moves, so it stays smooth on the phone while the app is busy.
 */
export function glideFrom(el: Element, transform: string, duration = BASE_MS): void {
  running.get(el)?.cancel();
  running.set(el, el.animate([{ transform }, { transform: 'none' }], { duration, easing: EASING }));
}

/** For an element on a page that glides by `shift`: keeps it at the same place on the screen. */
export function holdStill(el: Element, shift: number, duration: number): void {
  el.animate([{ transform: 'none' }, { transform: `translate3d(0, ${shift}px, 0)` }], {
    duration,
    easing: EASING,
    fill: 'forwards',
  });
}
