/** Finger travel that still counts as a press */
const MAX_TRAVEL = 24;
const MAX_PRESS_MS = 350;
const CLICK_WAIT_MS = 80;
/** A touch this soon after scrolling only stops the scroll */
const SCROLL_REST_MS = 120;

/**
 * Makes every button answer the first press. The browser drops the click when the finger slides a
 * little, and also the first tap after a sideways swipe, even when nothing scrolled. The button
 * then gets its click from here.
 */
export function installTapRescue(): void {
  let press: { id: number; x: number; y: number; at: number; button: HTMLElement } | null = null;
  let waiting = 0;
  let lastScroll = 0;
  let rescuedAt = -Infinity;

  const on = <K extends keyof DocumentEventMap>(type: K, run: (e: DocumentEventMap[K]) => void) =>
    document.addEventListener(type, run, { capture: true, passive: type !== 'click' });

  on('scroll', () => {
    lastScroll = performance.now();
    press = null;
  });
  on('pointerdown', (e) => {
    press = null;
    const button = e.target instanceof Element ? e.target.closest<HTMLElement>('button, [role="button"]') : null;
    const at = performance.now();
    if (e.pointerType !== 'touch' || !e.isPrimary || !button || at - lastScroll < SCROLL_REST_MS) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, at, button };
  });
  on('pointercancel', () => (press = null));
  on('pointerup', (e) => {
    const p = press;
    press = null;
    if (!p || p.id !== e.pointerId || performance.now() - p.at > MAX_PRESS_MS) return;
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > MAX_TRAVEL) return;
    window.clearTimeout(waiting);
    waiting = window.setTimeout(() => {
      waiting = 0;
      if (!p.button.isConnected) return;
      rescuedAt = performance.now();
      p.button.click();
    }, CLICK_WAIT_MS);
  });
  on('click', (e) => {
    if (!e.isTrusted) return;
    window.clearTimeout(waiting);
    // The browser was only late: this press already ran
    if (performance.now() - rescuedAt < 400) {
      e.stopPropagation();
      e.preventDefault();
    }
  });
}
