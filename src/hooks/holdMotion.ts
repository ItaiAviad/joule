/** A tap ends before this, so only a hold shows the motion */
const TAP_MS = 110;
const EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

const running = new WeakMap<Element, Animation>();

const scaleOf = (el: Element): string => {
  const { scale } = getComputedStyle(el);
  return scale === 'none' ? '1' : scale;
};

const play = (el: Element, frames: Keyframe[], options: KeyframeAnimationOptions): Animation => {
  const old = running.get(el);
  const next = el.animate(frames, options);
  old?.cancel();
  running.set(el, next);
  return next;
};

/** An element with a `data-hold-glow` inside also shows that color while it is held, and sinks deeper */
const glowOf = (el: Element) => el.querySelector('[data-hold-glow]');

/** The element sinks under the finger for as long as the hold needs. A wide one moves less. */
export function sinkIn(el: Element, holdMs: number): void {
  const glow = glowOf(el);
  if (glow) {
    play(glow, [{ opacity: 0 }, { opacity: 1 }], {
      delay: TAP_MS,
      duration: Math.max(80, holdMs - TAP_MS),
      easing: 'ease-in',
      fill: 'forwards',
    });
  }
  const scale = String(1 - Math.min(0.06, (glow ? 14 : 9) / Math.max(1, el.clientWidth)));
  play(el, [{ scale: scaleOf(el) }, { scale }], {
    delay: TAP_MS,
    duration: Math.max(80, holdMs - TAP_MS),
    easing: 'ease-out',
    fill: 'forwards',
  });
}

/** The finger left before the hold was complete */
export function sinkOut(el: Element): void {
  if (!running.has(el)) return;
  const glow = glowOf(el);
  if (glow) play(glow, [{ opacity: getComputedStyle(glow).opacity }, { opacity: 0 }], { duration: 140 });
  play(el, [{ scale: scaleOf(el) }, { scale: '1' }], { duration: 140, easing: EASING });
  running.delete(el);
}

/** The hold is complete: the element comes up with a small bounce */
export function popOut(el: Element): void {
  const glow = glowOf(el);
  if (glow) play(glow, [{ opacity: 1 }, { opacity: 0 }], { duration: 450, easing: 'ease-out' });
  const over = String(1 + Math.min(0.05, 6 / Math.max(1, el.clientWidth)));
  play(el, [{ scale: scaleOf(el) }, { scale: over, offset: 0.45 }, { scale: '1' }], { duration: 240, easing: 'ease-out' });
  running.delete(el);
}
