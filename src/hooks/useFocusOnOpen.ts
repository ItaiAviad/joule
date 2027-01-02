import { useEffect, useRef, type RefObject } from 'react';
import { native } from '@/native';

/**
 * Focuses the first field of a sheet and opens the keyboard together with the sheet, so the two
 * move as one. `onFocus` runs with it, for example to select the value, and once
 * more when the field has its value.
 */
export function useFocusOnOpen(
  ref: RefObject<HTMLInputElement | null>,
  open: boolean,
  resetKey?: number,
  onFocus?: (el: HTMLInputElement) => void
): void {
  const latest = useRef(onFocus);
  latest.current = onFocus;
  const openNow = useRef(open);
  openNow.current = open;

  useEffect(() => {
    if (!open) return;
    const focus = () => {
      const el = ref.current;
      // The user already swipes the sheet away: the keyboard must not come back
      if (!el || el.closest('[data-leaving]')) return;
      const focused = document.activeElement === el;
      if (!focused) el.focus({ preventScroll: true });
      latest.current?.(el);
      if (!focused) native()?.showKeyboard?.();
    };
    focus();
    const timers = [90, 320].map((ms) => window.setTimeout(focus, ms));
    // A sheet that closes at the same time, or a finger that is still down, can take the focus away.
    // It comes back in the same moment: later, the keyboard would already close and open again.
    const el = ref.current;
    const keep = () => openNow.current && !el?.closest('[data-leaving]') && el?.focus({ preventScroll: true });
    const letGo = () => el?.removeEventListener('blur', keep);
    el?.addEventListener('blur', keep);
    window.addEventListener('pointerdown', letGo, { capture: true, once: true });
    timers.push(window.setTimeout(letGo, 600));
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener('pointerdown', letGo, true);
      letGo();
    };
  }, [open, resetKey, ref]);
}
