import { useRef, type PointerEvent } from 'react';
import { haptics } from '@/core/haptics';
import { endPress } from '@/components/ui/tapRescue';
import { popOut, sinkIn, sinkOut } from './holdMotion';

const HOLD_MS = 420;
export const SLOP_PX = 8;
/** A scroll or swipe has moved by then */
export const REST_MS = 70;

/**
 * Props for an element that does one thing on a tap and another when held. `partsOf` names what moves
 * under the finger, when that is not the whole element. `onRest` runs as
 * soon as the finger rests, before the motion starts; a quick scroll or swipe never gets there, and
 * `onLeave` takes it back when a slow one does. Without `onHold` nothing moves or vibrates.
 */
export function useLongPress<T>(
  onTap: (item: T) => void,
  onHold: ((item: T) => void) | undefined,
  partsOf: (el: Element) => Element[] = (el) => [el],
  onRest?: (item: T) => void,
  onLeave?: () => void
) {
  const press = useRef<{ x: number; y: number; timer: number; rest: number; rested: boolean; held: boolean; parts: Element[] } | null>(null);

  const cancel = (left = false) => {
    if (press.current && !press.current.held) {
      if (left && press.current.rested) onLeave?.();
      window.clearTimeout(press.current.timer);
      window.clearTimeout(press.current.rest);
      press.current.parts.forEach(sinkOut);
      press.current = null;
    }
  };

  return (item: T) => ({
    onPointerDown: (e: PointerEvent) => {
      cancel();
      const state = { x: e.clientX, y: e.clientY, rested: false, held: false, timer: 0, rest: 0, parts: onHold ? partsOf(e.currentTarget) : [] };
      for (const part of state.parts) sinkIn(part, HOLD_MS);
      press.current = state;
      if (onRest) {
        state.rest = window.setTimeout(() => {
          state.rested = true;
          onRest(item);
        }, REST_MS);
      }
      if (onHold) {
        state.timer = window.setTimeout(() => {
          state.held = true;
          endPress();
          haptics.pick();
          state.parts.forEach(popOut);
          onHold(item);
        }, HOLD_MS);
      }
    },
    onPointerMove: (e: PointerEvent) => {
      const p = press.current;
      if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > SLOP_PX) cancel(true);
    },
    onPointerUp: () => cancel(),
    onPointerCancel: () => cancel(true),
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
