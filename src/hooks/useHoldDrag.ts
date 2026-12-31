import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { haptics } from '@/core/haptics';

const HOLD_MS = 320;
/** Finger travel that turns a hold into a scroll, and a held item into a drag */
const SLOP = 9;
/** Distance from the screen's top and bottom where the page scrolls by itself */
const EDGE_TOP = 150;
const EDGE_BOTTOM = 150;

interface HoldDragOptions<T> {
  /** The item was held and released in place */
  onHold: (item: T) => void;
  /** The item was dropped on another slot */
  onDrop: (item: T, slot: number) => void;
  slotOf: (item: T) => number;
}

/**
 * Press and hold a row, then drag it to a `[data-hour-slot]` of the same list. Everything that
 * follows the finger is written straight to the DOM; React renders only when the slot changes.
 */
export function useHoldDrag<T>({ onHold, onDrop, slotOf }: HoldDragOptions<T>) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const ghostRef = useRef<HTMLDivElement | null>(null);
  const [held, setHeld] = useState<T | null>(null);
  const [overSlot, setOverSlot] = useState<number | null>(null);
  const options = useRef({ onHold, onDrop, slotOf });
  options.current = { onHold, onDrop, slotOf };

  const press = useRef<{ timer: number; x: number; y: number } | null>(null);
  const live = useRef<{ item: T; x: number; y: number; x0: number; y0: number; moved: boolean; slot: number } | null>(null);
  /** Slot that must stay at this height on screen while empty hours appear or disappear around it */
  const anchor = useRef<{ slot: number; top: number } | null>(null);
  const suppressClickUntil = useRef(0);

  const slotTop = (slot: number) =>
    listRef.current?.querySelector(`[data-hour-slot="${slot}"]`)?.getBoundingClientRect().top;

  const cancelPress = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  };

  const onHoldStart = useCallback((item: T, e: React.PointerEvent) => {
    if (!e.isPrimary || live.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
    cancelPress();
    const { clientX: x, clientY: y } = e;
    const timer = window.setTimeout(() => {
      press.current = null;
      const slot = options.current.slotOf(item);
      live.current = { item, x, y, x0: x, y0: y, moved: false, slot };
      const top = slotTop(slot);
      if (top !== undefined) anchor.current = { slot, top };
      haptics.pick();
      setOverSlot(slot);
      setHeld(item);
    }, HOLD_MS);
    press.current = { timer, x, y };
  }, []);

  // Empty hours were just added or removed: scroll by the same amount, so nothing moves under the finger
  useLayoutEffect(() => {
    const a = anchor.current;
    anchor.current = null;
    if (!a) return;
    const top = slotTop(a.slot);
    if (top !== undefined && Math.abs(top - a.top) > 1) window.scrollBy(0, top - a.top);
  }, [held]);

  useEffect(() => {
    const track = (e: PointerEvent) => {
      const p = press.current;
      if (p && (Math.abs(e.clientX - p.x) > SLOP || Math.abs(e.clientY - p.y) > SLOP)) cancelPress();
      const l = live.current;
      if (!l || !e.isPrimary) return;
      l.x = e.clientX;
      l.y = e.clientY;
      if (Math.hypot(l.x - l.x0, l.y - l.y0) > SLOP) l.moved = true;
    };
    const release = (e: PointerEvent) => {
      cancelPress();
      const l = live.current;
      if (!l || !e.isPrimary) return;
      live.current = null;
      suppressClickUntil.current = performance.now() + 350;
      const dropped = e.type === 'pointerup' && l.moved && l.slot !== options.current.slotOf(l.item);
      const keep = dropped ? l.slot : options.current.slotOf(l.item);
      const top = slotTop(keep);
      if (top !== undefined) anchor.current = { slot: keep, top };
      setHeld(null);
      setOverSlot(null);
      if (dropped) {
        haptics.success();
        options.current.onDrop(l.item, l.slot);
      } else if (!l.moved && e.type === 'pointerup') {
        options.current.onHold(l.item);
      }
    };
    window.addEventListener('pointermove', track);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);

    // The browser starts a scroll on the first move unless this listener, present from the
    // start of the touch, claims it. Without it Android cancels the drag at once.
    const list = listRef.current;
    const claim = (e: TouchEvent) => {
      if (live.current && e.cancelable) e.preventDefault();
    };
    const noMenu = (e: Event) => e.preventDefault();
    list?.addEventListener('touchmove', claim, { passive: false });
    list?.addEventListener('contextmenu', noMenu);
    return () => {
      cancelPress();
      window.removeEventListener('pointermove', track);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      list?.removeEventListener('touchmove', claim);
      list?.removeEventListener('contextmenu', noMenu);
    };
  }, []);

  // While dragging: move the ghost, scroll near the edges, find the slot under the finger
  useEffect(() => {
    if (held === null) return;
    let frame = 0;
    const step = () => {
      const l = live.current;
      if (!l) return;
      if (ghostRef.current) {
        ghostRef.current.style.transform = `translate3d(${l.x}px, ${l.y}px, 0) translate(-50%, -135%)`;
      }
      if (l.moved) {
        const above = EDGE_TOP - l.y;
        const below = l.y - (window.innerHeight - EDGE_BOTTOM);
        const speed = above > 0 ? -above : below > 0 ? below : 0;
        if (speed) window.scrollBy(0, Math.sign(speed) * Math.min(14, 2 + Math.abs(speed) * 0.1));
        const slots = [...(listRef.current?.querySelectorAll<HTMLElement>('[data-hour-slot]') ?? [])];
        const hit = slots.find((el) => l.y < el.getBoundingClientRect().bottom) ?? slots[slots.length - 1];
        const slot = Number(hit?.dataset.hourSlot ?? l.slot);
        if (slot !== l.slot) {
          l.slot = slot;
          haptics.tick();
          setOverSlot(slot);
        }
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [held]);

  return {
    listRef,
    ghostRef,
    held,
    overSlot,
    onHoldStart,
    /** True right after a hold, when the browser still sends the click of that same touch */
    justHeld: () => performance.now() < suppressClickUntil.current,
  };
}
