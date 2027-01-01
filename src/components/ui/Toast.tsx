import { useLayoutEffect, useState } from 'react';
import { haptics } from '@/core/haptics';
import { hideToast, useToast } from '@/store/useToast';

type Current = ReturnType<typeof useToast.getState>;
type Shown = Current & { leaving?: 'replaced' | 'out' };

/**
 * One short message above the nav bar, or above the keyboard while that is open. A tap on it
 * dismisses it; only the action button acts.
 */
export function Toast() {
  const current = useToast();
  const [shown, setShown] = useState<Shown[]>([]);

  useLayoutEffect(() => {
    const isNew = current.message !== null;
    setShown((prev) => [
      ...prev
        .filter((t) => !isNew || t.id !== current.id)
        .map((t): Shown => (t.leaving ? t : { ...t, leaving: isNew ? 'replaced' : 'out' })),
      ...(isNew ? [current] : []),
    ]);
  }, [current]);

  if (shown.length === 0) return null;
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-24 z-[80] grid justify-items-center transition-transform duration-150 ease-out"
      // 6rem above the bottom for the nav bar, or 0.75rem above an open keyboard
      style={{ transform: 'translate3d(0, min(0px, calc(5.25rem - var(--keyboard-inset, 0px))), 0)' }}
    >
      {shown.map(({ id, message, action, leaving }) => (
        <div
          key={id}
          role={leaving ? undefined : 'status'}
          aria-hidden={Boolean(leaving)}
          onAnimationEnd={() => leaving && setShown((prev) => prev.filter((t) => t.id !== id))}
          className={`glass-floating glass-solid col-start-1 row-start-1 grid h-11 w-max max-w-[88vw] auto-cols-fr grid-flow-col overflow-hidden rounded-full text-xs font-medium ${
            leaving === 'replaced'
              ? 'animate-toast-replaced'
              : leaving
                ? 'animate-toast-out'
                : 'animate-toast-in pointer-events-auto'
          }`}
        >
          <button type="button" onClick={hideToast} className="truncate px-4 text-zinc-100">
            {message}
          </button>
          {action && (
            <button
              type="button"
              onClick={() => {
                haptics.tick();
                hideToast();
                action.run();
              }}
              className="border-l border-white/10 px-4 font-semibold text-accent-pale active:bg-white/[0.08]"
            >
              {action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
