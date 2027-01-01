import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '@/store/useAppStore';

type State = ReturnType<typeof useAppStore.getState>;

const SETTLE_MS = 380;

/**
 * Store fields that arrive shortly after a change instead of in the same frame. For long
 * lists that are hidden or not what the user looks at, so they never slow an animation down.
 * With `hold`, changes wait until it ends: rows must not reorder under the finger.
 */
export function useSettledStore<K extends keyof State>(keys: readonly K[], hold = false): Pick<State, K> {
  const read = () => {
    const s = useAppStore.getState();
    return Object.fromEntries(keys.map((k) => [k, s[k]])) as Pick<State, K>;
  };
  const [value, setValue] = useState(read);
  const readRef = useRef(read);
  readRef.current = read;

  // A sheet that opens with the app does not wait for the saved data: show it as soon as it is there
  useEffect(() => {
    if (useAppStore.getState().hydrated) return setValue(readRef.current());
    const unsubscribe = useAppStore.subscribe((s) => {
      if (!s.hydrated) return;
      unsubscribe();
      setValue(readRef.current());
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (hold) return;
    let timer = 0;
    const update = () => {
      timer = 0;
      setValue((prev) => {
        const next = readRef.current();
        return (Object.keys(next) as K[]).some((k) => next[k] !== prev[k]) ? next : prev;
      });
    };
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(update, SETTLE_MS);
    };
    schedule();
    const unsubscribe = useAppStore.subscribe(schedule);
    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, [hold]);

  return value;
}
