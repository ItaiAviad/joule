import { useRef, type PointerEvent } from 'react';
import { haptics } from '@/core/haptics';
import { endPress } from '@/components/ui/tapRescue';
import { popOut, sinkIn, sinkOut } from './holdMotion';

const HOLD_MS = 420;
const SLOP_PX = 8;

/** Props for an element that does one thing on a tap and another when held. */
export function useLongPress<T>(onTap: (item: T) => void, onHold: (item: T) => void) {
  const press = useRef<{ x: number; y: number; timer: number; held: boolean; el: Element } | null>(null);

  const cancel = () => {
    if (press.current && !press.current.held) {
      window.clearTimeout(press.current.timer);
      sinkOut(press.current.el);
      press.current = null;
    }
  };

  return (item: T) => ({
    onPointerDown: (e: PointerEvent) => {
      cancel();
      const state = { x: e.clientX, y: e.clientY, held: false, timer: 0, el: e.currentTarget };
      sinkIn(state.el, HOLD_MS);
      state.timer = window.setTimeout(() => {
        state.held = true;
        endPress();
        haptics.pick();
        popOut(state.el);
        onHold(item);
      }, HOLD_MS);
      press.current = state;
    },
    onPointerMove: (e: PointerEvent) => {
      const p = press.current;
      if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > SLOP_PX) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    onClick: () => {
      const held = press.current?.held;
      press.current = null;
      if (held) return;
      haptics.tap();
      onTap(item);
    },
  });
}
