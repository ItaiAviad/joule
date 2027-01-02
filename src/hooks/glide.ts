/** Starts gently: a page that moves a quarter of its way in the first frame looks like a jump */
const EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';
/** Everything that moves in one change shares this duration, or the parts drift against each other */
const GLIDE_MS = 300;

const running = new WeakMap<Element, Animation>();

/** Current transform of an element that still glides, so a second change continues from there */
export function glidingMatrix(el: Element): DOMMatrix | null {
  return running.get(el)?.playState === 'running' ? new DOMMatrix(getComputedStyle(el).transform) : null;
}

/**
 * The layout already changed: show the element at its old place and glide it to the new one.
 * Only a transform moves, so it stays smooth on the phone while the app is busy.
 */
export function glideFrom(el: Element, transform: string): void {
  running.get(el)?.cancel();
  running.set(el, el.animate([{ transform }, { transform: 'none' }], { duration: GLIDE_MS, easing: EASING }));
}

/** Moves an element up and down in step with what glides, and leaves it there */
export const glideBetween = (el: Element, from: number, to: number): Animation =>
  el.animate(
    [from, to].map((y) => ({ transform: `translate3d(0, ${y}px, 0)` })),
    { duration: GLIDE_MS, easing: EASING, fill: to === 0 ? 'none' : 'forwards' }
  );

/** Where an element will be when it and everything around it stopped gliding */
export function restingRect(el: Element): { top: number; bottom: number; left: number; right: number; width: number } {
  const { top, bottom, left, right, width } = el.getBoundingClientRect();
  let shift = 0;
  for (let n: Element | null = el; n; n = n.parentElement) shift += glidingMatrix(n)?.m42 ?? 0;
  return { top: top - shift, bottom: bottom - shift, left, right, width };
}

/** How far a sheet body is scrolled into its room for the keyboard: it moves back by this when that closes */
export function keyboardRoomUsed(body: HTMLElement): number {
  const room = parseFloat(body.style.getPropertyValue('--sheet-kb-pad')) || 0;
  if (room === 0) return 0;
  return Math.max(0, body.scrollTop - Math.max(0, body.scrollHeight - room - body.clientHeight));
}

/** For an element on a page that glides by `shift`: keeps it at the same place on the screen. */
export function holdStill(el: Element, shift: number): void {
  el.animate([{ transform: 'none' }, { transform: `translate3d(0, ${shift}px, 0)` }], {
    duration: GLIDE_MS,
    easing: EASING,
    fill: 'forwards',
  });
}
