/** Lightweight haptic feedback wrapper (Android Chrome / Capacitor friendly, silent no-op elsewhere) */
export const haptics = {
  tap(): void {
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(8);
      }
    } catch {
      // ignore
    }
  },
  success(): void {
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate([10, 30, 14]);
      }
    } catch {
      // ignore
    }
  },
  delete(): void {
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate([18, 20, 10]);
      }
    } catch {
      // ignore
    }
  },
};
