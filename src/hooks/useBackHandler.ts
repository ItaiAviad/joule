import { useEffect, useRef } from 'react';
import { pushBackHandler } from '@/core/backStack';

export function useBackHandler(active: boolean, onBack: () => void) {
  const cbRef = useRef(onBack);
  cbRef.current = onBack;

  useEffect(() => {
    if (!active) return;
    return pushBackHandler(() => cbRef.current());
  }, [active]);
}
