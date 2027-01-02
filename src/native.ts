/** The Android app's own functions (`MainActivity.JouleBridge`); undefined in a browser. */
interface JouleAndroid {
  mark?: (name: string) => void;
  notifyReady?: () => void;
  consumePendingShortcut?: () => string | null;
  showKeyboard?: () => void;
  hideKeyboard?: () => void;
  /** Height of the system bar that lies over the bottom of the page, in CSS pixels */
  safeBottom?: () => number;
  /** Keeps the app in memory, so shortcuts open at once */
  canFastStart?: () => boolean;
  fastStart?: () => boolean;
  setFastStart?: (on: boolean) => void;
  haptic?: (kind: string) => void;
  /** Reads Latin text and numbers in a JPEG (base64). Answers with the event `joule-text` */
  readText?: (id: number, jpeg: string) => void;
  warmReader?: () => void;
  closeReader?: () => void;
  suppressActionMode?: (ms: number) => void;
  saveFile?: (name: string, mime: string, text: string) => string | null;
  /** Writes the backup of a day to Downloads/Joule and keeps the last 7 */
  saveBackup?: (day: string, text: string) => boolean;
  /** What the home screen widget shows (JSON, see `store/widget`) */
  setWidget?: (day: string) => void;
  openFile?: (address: string, mime: string) => void;
}

export const native = (): JouleAndroid | undefined =>
  (window as Window & { JouleAndroid?: JouleAndroid }).JouleAndroid;

let safe = 0;
/** What the page keeps free for the system bar at the bottom. Its background still shows there. */
export const safeBottom = (): number => safe;
const setSafeBottom = (px: number) => {
  safe = px;
  document.documentElement.style.setProperty('--safe-bottom', `${px}px`);
};

/** Measured from the top of the system bar, not from the screen edge */
let inset = 0;
if (typeof window !== 'undefined') {
  const px = native()?.safeBottom?.();
  if (px !== undefined) setSafeBottom(px);
  window.addEventListener('joule-safe-bottom', (e) => setSafeBottom((e as CustomEvent<number>).detail));
  window.addEventListener('joule-keyboard', (e) => {
    inset = (e as CustomEvent<number>).detail ?? 0;
  });
  // Inherited variables make the browser check the style of every element below them on each change,
  // in the middle of the keyboard motion. These stay on the element that has them.
  for (const name of ['--keyboard-inset', '--sheet-kb', '--sheet-kb-pad']) {
    try {
      CSS.registerProperty({ name, syntax: '<length>', inherits: false, initialValue: '0px' });
    } catch {
      // Registered before, or an old browser: it works the same, only slower
    }
  }
}

/** Height of the open keyboard in CSS pixels */
export const keyboardInset = (): number => inset;

/**
 * Closes the keyboard and tells the page at once. Without it the page hears about the change only
 * after the keyboard moved, and everything placed in the meantime jumps.
 */
export function closeKeyboard(): void {
  const active = document.activeElement;
  if (active instanceof HTMLElement && active !== document.body) active.blur();
  native()?.hideKeyboard?.();
  if (inset > 0) window.dispatchEvent(new CustomEvent('joule-keyboard', { detail: 0 }));
}
