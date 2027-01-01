import { native } from '@/native';

/**
 * Selects an input's full text so typing immediately replaces it, while asking
 * the Android native shell to suppress the floating Cut/Copy/Paste toolbar.
 */
export function selectInputSilently(el: HTMLInputElement): void {
  native()?.suppressActionMode?.(650);
  el.select();
  requestAnimationFrame(() => {
    native()?.suppressActionMode?.(650);
    el.select();
  });
}

/** Every number field in the app selects its value on focus, so typing replaces it. */
export function installNumberFieldSelect(): void {
  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (el instanceof HTMLInputElement && 'number' in el.dataset) {
      selectInputSilently(el);
    }
  });
}
