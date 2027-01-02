/** Finger travel that still counts as a press */
const MAX_TRAVEL = 24;
/** Up or down on the sticky bar of a sheet: more than this was meant to scroll, not to save */
const MAX_FOOTER_TRAVEL = 12;
const MAX_PRESS_MS = 350;
const CLICK_WAIT_MS = 80;
/** A touch this soon after scrolling only stops the scroll */
const SCROLL_REST_MS = 120;

/** The finger is still down, but a hold or a swipe already did what it wanted */
let answered = false;

/**
 * Call it when a hold opens something: the rest of the touch then does nothing. The browser would
 * give it to what lies under the finger by now, which takes the focus or even presses a button.
 */
export const endPress = (): void => void (answered = true);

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
  let forget = 0;

  const on = <K extends keyof DocumentEventMap>(type: K, run: (e: DocumentEventMap[K]) => void) =>
    document.addEventListener(type, run, { capture: true, passive: !/^(click|mousedown|contextmenu)$/.test(type) });

  on('scroll', () => {
    lastScroll = performance.now();
    press = null;
  });
  const ignore = (e: Event) => {
    e.stopPropagation();
    e.preventDefault();
  };
  on('mousedown', (e) => answered && ignore(e));
  on('contextmenu', (e) => answered && ignore(e));
  on('pointerdown', (e) => {
    press = null;
    answered = false;
    window.clearTimeout(forget);
    const button = e.target instanceof Element ? e.target.closest<HTMLElement>('button, [role="button"]') : null;
    const at = performance.now();
    if (e.pointerType !== 'touch' || !e.isPrimary || !button || at - lastScroll < SCROLL_REST_MS) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, at, button };
  });
  on('pointercancel', () => (press = null));
  on('pointerup', (e) => {
    const p = press;
    press = null;
    if (answered) return void (forget = window.setTimeout(() => (answered = false), 400));
    if (!p || p.id !== e.pointerId || performance.now() - p.at > MAX_PRESS_MS) return;
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > MAX_TRAVEL) return;
    if (Math.abs(e.clientY - p.y) > MAX_FOOTER_TRAVEL && p.button.closest('[data-sheet-footer]')) return;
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
    if (answered || performance.now() - rescuedAt < 400) ignore(e);
  });
}
