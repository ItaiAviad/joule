import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** A bar that takes the nav bar's place for as long as it is shown. */
export function BottomDock({ children }: { children: ReactNode }) {
  useEffect(() => {
    document.documentElement.toggleAttribute('data-selecting', true);
    return () => void document.documentElement.toggleAttribute('data-selecting', false);
  }, []);

  return createPortal(
    <div className="animate-popover-in fixed right-0 bottom-0 left-0 z-[45] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      {children}
    </div>,
    document.getElementById('joule-portal-root') ?? document.body
  );
}
