const MOVE: KeyframeAnimationOptions = { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' };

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
  running.set(el, el.animate([{ transform }, { transform: 'none' }], MOVE));
}
