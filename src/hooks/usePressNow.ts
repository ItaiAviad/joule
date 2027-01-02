import { useRef, type PointerEvent } from 'react';
import { REST_MS, SLOP_PX } from './useLongPress';

/**
 * For a choice that a tap turns on or off: it changes as soon as the finger rests, before it lifts.
 * When a scroll follows, `undo` takes it back. With `now` off it is a usual click. `run` hears whether
 * the finger is still down.
 */
export function usePressNow(run: (early: boolean) => void, undo: () => void, now = true, restMs = REST_MS) {
  const press = useRef<{ x: number; y: number; timer: number } | null>(null);
  const done = useRef(false);

  const end = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  };
  const leave = () => {
    end();
    if (done.current) undo();
    done.current = false;
  };

  return {
    onPointerDown: (e: PointerEvent) => {
      end();
      done.current = false;
      if (!now) return;
      const timer = window.setTimeout(() => {
        done.current = true;
        run(true);
      }, restMs);
      press.current = { x: e.clientX, y: e.clientY, timer };
    },
    onPointerMove: (e: PointerEvent) => {
      const p = press.current;
      if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > SLOP_PX) leave();
    },
    onPointerUp: end,
    onPointerCancel: leave,
    onClick: () => {
      // The choice can change what this element does, so the click of the same touch counts for nothing
      if (!done.current) run(false);
      done.current = false;
    },
  };
}
