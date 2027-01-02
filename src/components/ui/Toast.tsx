import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { haptics } from '@/core/haptics';
import { keyboardInset } from '@/native';
import { hideToast, useToast } from '@/store/useToast';

type Current = ReturnType<typeof useToast.getState>;
/** From its place above the nav bar to 0.75rem above an open keyboard */
const lift = (keyboardPx: number) => `translate3d(0, min(0px, calc(5.25rem - ${keyboardPx}px)), 0)`;

type Shown = Current & { leaving?: 'replaced' | 'out' };

/**
 * One short message above the nav bar, or above the keyboard while that is open. A tap on it
 * dismisses it; only the action button acts.
 */
export function Toast() {
  const current = useToast();
  const [shown, setShown] = useState<Shown[]>([]);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onKeyboard = () => {
      if (rootRef.current) rootRef.current.style.transform = lift(keyboardInset());
    };
    window.addEventListener('joule-keyboard', onKeyboard);
    return () => window.removeEventListener('joule-keyboard', onKeyboard);
  }, []);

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
      ref={rootRef}
      // A tap must not take the focus from a field, which would close the keyboard
      onMouseDown={(e) => e.preventDefault()}
      className="pointer-events-none fixed inset-x-0 bottom-[calc(6rem+var(--safe-bottom))] z-[80] grid justify-items-center transition-transform duration-150 ease-out"
      style={{ transform: lift(keyboardInset()) }}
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
