/** How a page or pane that was let go moves to its place */
export const SLIDE_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
/** The same way after a tap */
export const SLIDE_TAP_MS = 260;

interface SideDrag {
  /** Whether a touch that starts here may become a swipe */
  accept: (target: HTMLElement | null) => boolean;
  /** The finger goes sideways (`dx` under 0 is left). False leaves the touch to others. */
  start: (dx: number, target: HTMLElement | null) => boolean;
  move: (dx: number) => void;
  /** `fast`: the finger still moved in the direction of the swipe when it let go */
  end: (dx: number, fast: boolean) => void;
}

/** Time that the rest of the way takes after the finger lets go */
export const slideMs = (left: number, whole: number) => Math.round(85 + Math.min(1, left / whole) * 75);

/** Past a quarter of the width, or fast: the swipe goes on by itself */
export const swipeCommits = (dx: number, width: number, fast: boolean) => Math.abs(dx) >= width * 0.25 || fast;

/** Sideways swipes of one finger between pages or panes. Vertical moves stay normal scrolls. */
export function listenSideDrag(el: HTMLElement, drag: SideDrag): () => void {
  let swipe: {
    target: HTMLElement | null;
    startX: number;
    startY: number;
    lastX: number;
    lastT: number;
    vx: number;
    sideways: boolean;
  } | null = null;

  const onStart = (e: TouchEvent) => {
    swipe = null;
    const touch = e.touches[0];
    const target = e.target as HTMLElement | null;
    if (e.touches.length !== 1 || !touch || !drag.accept(target)) return;
    swipe = {
      target,
      startX: touch.clientX,
      startY: touch.clientY,
      lastX: touch.clientX,
      lastT: performance.now(),
      vx: 0,
      sideways: false,
    };
  };

  const onMove = (e: TouchEvent) => {
    const s = swipe;
    const touch = e.touches[0];
    if (!s || !touch || e.touches.length !== 1) return;
    // Something that is dragged, such as a food in the timeline, owns this touch
    if (e.defaultPrevented && !s.sideways) {
      swipe = null;
      return;
    }
    const dx = touch.clientX - s.startX;
    if (!s.sideways) {
      const dy = Math.abs(touch.clientY - s.startY);
      if (dy > 10 && dy >= Math.abs(dx) * 0.85) {
        swipe = null;
      } else if (Math.abs(dx) >= 12 && Math.abs(dx) > dy * 1.35) {
        if (!drag.start(dx, s.target)) {
          swipe = null;
          return;
        }
        s.sideways = true;
        s.startX = s.lastX = touch.clientX;
        s.lastT = performance.now();
      }
      return;
    }
    // Prevent browser vertical scroll / gesture cancellation once the swipe is sideways
    if (e.cancelable) e.preventDefault();
    const now = performance.now();
    s.vx = s.vx * 0.4 + ((touch.clientX - s.lastX) / Math.max(1, now - s.lastT)) * 0.6;
    s.lastX = touch.clientX;
    s.lastT = now;
    drag.move(dx);
  };

  const onEnd = () => {
    const s = swipe;
    swipe = null;
    if (!s?.sideways) return;
    const dx = s.lastX - s.startX;
    drag.end(dx, dx < 0 ? s.vx < -0.35 : s.vx > 0.35);
  };

  el.addEventListener('touchstart', onStart, { passive: true });
  el.addEventListener('touchmove', onMove, { passive: false });
  el.addEventListener('touchend', onEnd, { passive: true });
  el.addEventListener('touchcancel', onEnd, { passive: true });
  return () => {
    el.removeEventListener('touchstart', onStart);
    el.removeEventListener('touchmove', onMove);
    el.removeEventListener('touchend', onEnd);
    el.removeEventListener('touchcancel', onEnd);
  };
}
