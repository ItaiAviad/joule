import { useCallback, useRef, useState } from 'react';
import { toggleSelected } from '@/core/nutrition';
import type { FoodLogEntry } from '@/types/nutrition';

const NONE: ReadonlySet<string> = new Set();

/** The selected foods of a list. The functions never change. */
export function useSelection() {
  const [selectedIds, setSelectedIds] = useState(NONE);
  const before = useRef(NONE);
  const toggle = useCallback(
    (entries: readonly FoodLogEntry[]) =>
      setSelectedIds((prev) => {
        before.current = prev;
        return toggleSelected(prev, entries);
      }),
    []
  );
  /** Undoes the last `toggle`, for `usePressNow` */
  const takeBack = useCallback(() => setSelectedIds(before.current), []);
  const clear = useCallback(() => setSelectedIds(NONE), []);
  return { selectedIds, toggle, takeBack, clear };
}
