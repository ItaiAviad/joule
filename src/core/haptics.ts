type HapticKind = 'tick' | 'pick' | 'success' | 'delete' | 'scan';

/** Fallback for browsers; the Android app plays the phone's own tuned effects instead */
const PATTERNS: Record<HapticKind, number | number[]> = {
  tick: 6,
  pick: 14,
  success: 18,
  delete: [14, 40, 14],
  scan: [20, 50, 28],
};

function play(kind: HapticKind): void {
  try {
    const bridge = (window as Window & { JouleAndroid?: { haptic?: (kind: string) => void } }).JouleAndroid;
    if (bridge?.haptic) bridge.haptic(kind);
    else navigator.vibrate?.(PATTERNS[kind]);
  } catch {
    // No vibration motor or permission: silence is fine
  }
}

/** Vibration is for moments that matter; if every press buzzed, none would mean anything. */
export const haptics = {
  /** A plain button press. Silent on purpose: change it here to make every press buzz. */
  tap(): void {},
  /** Passing a step during a gesture: a new hour while dragging, the point where a swipe acts */
  tick: () => play('tick'),
  /** An item is picked up or selected by a long press */
  pick: () => play('pick'),
  /** Something is logged or saved */
  success: () => play('success'),
  delete: () => play('delete'),
  /** A barcode is read */
  scan: () => play('scan'),
};
