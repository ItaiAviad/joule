/** The Android app's own functions (`MainActivity.JouleBridge`); undefined in a browser. */
interface JouleAndroid {
  mark?: (name: string) => void;
  notifyReady?: () => void;
  consumePendingShortcut?: () => string | null;
  showKeyboard?: () => void;
  hideKeyboard?: () => void;
  /** Keeps the app in memory, so shortcuts open at once */
  fastStart?: () => boolean;
  setFastStart?: (on: boolean) => void;
  haptic?: (kind: string) => void;
  suppressActionMode?: (ms: number) => void;
  saveFile?: (name: string, mime: string, text: string) => string | null;
  openFile?: (address: string, mime: string) => void;
}

export const native = (): JouleAndroid | undefined =>
  (window as Window & { JouleAndroid?: JouleAndroid }).JouleAndroid;

/** Height of the open keyboard in CSS pixels */
export const keyboardInset = (): number =>
  parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--keyboard-inset')) || 0;

/**
 * Closes the keyboard and tells the page at once. Without it the page hears about the change only
 * after the keyboard moved, and everything placed in the meantime jumps.
 */
export function closeKeyboard(): void {
  const active = document.activeElement;
  if (active instanceof HTMLElement && active !== document.body) active.blur();
  native()?.hideKeyboard?.();
  if (keyboardInset() === 0) return;
  document.documentElement.style.setProperty('--keyboard-inset', '0px');
  window.dispatchEvent(new CustomEvent('joule-keyboard', { detail: 0 }));
}
