import { haptics } from '@/core/haptics';
import { hideToast, useToast } from '@/store/useToast';

/** One short message above the nav bar. A tap on it dismisses it; only the action button acts. */
export function Toast() {
  const { id, message, action } = useToast();
  if (!message) return null;
  return (
    <div
      key={id}
      role="status"
      className="glass-floating glass-solid animate-popover-in fixed bottom-24 left-1/2 z-[80] grid h-11 w-max max-w-[88vw] -translate-x-1/2 auto-cols-fr grid-flow-col overflow-hidden rounded-full text-xs font-medium"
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
  );
}
