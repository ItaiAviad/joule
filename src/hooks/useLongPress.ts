import { useRef, type PointerEvent } from 'react';
import { haptics } from '@/core/haptics';
import { endPress } from '@/components/ui/tapRescue';
import { popOut, sinkIn, sinkOut } from './holdMotion';

const HOLD_MS = 420;
const SLOP_PX = 8;
/** A scroll or swipe has moved by then */
const REST_MS = 70;

/**
 * Props for an element that does one thing on a tap and another when held. `partsOf` names what moves
 * under the finger, when that is not the whole element. `onRest` runs as
 * soon as the finger rests, before the motion starts; a scroll or swipe never gets there.
 */
export function useLongPress<T>(
  onTap: (item: T) => void,
  onHold: (item: T) => void,
  partsOf: (el: Element) => Element[] = (el) => [el],
  onRest?: (item: T) => void
) {
  const press = useRef<{ x: number; y: number; timer: number; rest: number; held: boolean; parts: Element[] } | null>(null);

  const cancel = () => {
    if (press.current && !press.current.held) {
      window.clearTimeout(press.current.timer);
      window.clearTimeout(press.current.rest);
      press.current.parts.forEach(sinkOut);
      press.current = null;
    }
  };

  return (item: T) => ({
    onPointerDown: (e: PointerEvent) => {
      cancel();
      const state = { x: e.clientX, y: e.clientY, held: false, timer: 0, rest: 0, parts: partsOf(e.currentTarget) };
      for (const part of state.parts) sinkIn(part, HOLD_MS);
      if (onRest) state.rest = window.setTimeout(() => onRest(item), REST_MS);
      state.timer = window.setTimeout(() => {
        state.held = true;
        endPress();
        haptics.pick();
        state.parts.forEach(popOut);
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
