interface JouleAndroidBridge {
  suppressActionMode?: (durationMs: number) => void;
}

/**
 * Selects an input's full text so typing immediately replaces it, while asking
 * the Android native shell to suppress the floating Cut/Copy/Paste toolbar.
 */
export function selectInputSilently(el: HTMLInputElement): void {
  const bridge = (window as Window & { JouleAndroid?: JouleAndroidBridge }).JouleAndroid;
  bridge?.suppressActionMode?.(650);
  el.select();
  requestAnimationFrame(() => {
    bridge?.suppressActionMode?.(650);
    el.select();
  });
}
