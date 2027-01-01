import { useEffect, useRef } from 'react';
import { SHEET_EXIT_MS } from '@/core/motion';

/**
 * Runs once a sheet has left the screen. Sheets stay mounted, so anything opened inside one
 * (preferences, expanded lists) must be closed here, or it is still open next time.
 */
export function useOnSheetClosed(open: boolean, reset: () => void): void {
  const resetRef = useRef(reset);
  resetRef.current = reset;
  const wasOpen = useRef(open);

  useEffect(() => {
    const closed = wasOpen.current && !open;
    wasOpen.current = open;
    if (!closed) return;
    const timer = window.setTimeout(() => resetRef.current(), SHEET_EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [open]);
}
