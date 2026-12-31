import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { pageScroller, pageViewport } from '@/hooks/pageScroller';

const MOVE: KeyframeAnimationOptions = { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' };
const FADE_IN: KeyframeAnimationOptions = { duration: 180, delay: 60, easing: 'ease-out', fill: 'backwards' };
const FADE_OUT: KeyframeAnimationOptions = { duration: 110, easing: 'ease-out', fill: 'forwards' };

interface Box {
  top: number;
  left: number;
  width: number;
}
interface Snapshot {
  width: number;
  rows: Map<HTMLElement, Box>;
  surfaceHeight: number;
  instant: boolean;
}

const running = new WeakMap<Element, Animation>();

/** Current transform of an element that is still moving, so a second change continues from there */
function currentMatrix(el: Element): DOMMatrix | null {
  return running.get(el)?.playState === 'running' ? new DOMMatrix(getComputedStyle(el).transform) : null;
}

function play(el: Element, from: string): void {
  running.get(el)?.cancel();
  running.set(el, el.animate([{ transform: from }, { transform: 'none' }], MOVE));
}

const nearScreen = (el: HTMLElement, shift: number) => {
  const { top, bottom } = el.getBoundingClientRect();
  const view = pageViewport();
  return Math.max(bottom, bottom + shift) > view.top - 80 && Math.min(top, top + shift) < view.bottom + 80;
};

/** Removed rows are out of React's hands: show them where they were while they fade */
function fadeOut(row: HTMLElement, box: Box, list: HTMLElement): void {
  row.removeAttribute('data-row');
  row.inert = true;
  Object.assign(row.style, {
    position: 'absolute',
    top: `${box.top}px`,
    left: `${box.left}px`,
    width: `${box.width}px`,
    pointerEvents: 'none',
  });
  // First, so `divide-y` still finds the real last row
  list.prepend(row);
  row.animate([{ opacity: 1 }, { opacity: 0 }], FADE_OUT).onfinish = () => row.remove();
}

/**
 * A list whose rows glide when one is added or removed. The new layout is applied at once and
 * the rows then travel from their old places with transforms only, so no frame needs layout.
 * Children are `AnimatedRow`s with stable keys. Give the list a new `key` when it shows
 * different data, such as another day. Inside a card that ends with the list, use `AnimatedCard`.
 */
export function AnimatedRows({
  children,
  className = '',
  instant = false,
}: {
  children: ReactNode;
  className?: string;
  /** No motion for changes while this is on, or in the change that turns it off */
  instant?: boolean;
}) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const last = useRef<Snapshot | null>(null);
  // Read before React changes the page: a shorter page can move the scroll position
  const scrollBefore = pageScroller().scrollTop;

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const outermost = !list.parentElement?.closest('[data-rows]');
    const surface = outermost
      ? list.closest('[data-card]')?.querySelector<HTMLElement>(':scope > [data-card-surface]')
      : null;

    const rows = new Map<HTMLElement, Box>();
    for (const el of list.children) {
      if (el instanceof HTMLElement && el.hasAttribute('data-row')) {
        rows.set(el, { top: el.offsetTop, left: el.offsetLeft, width: el.offsetWidth });
      }
    }
    const next: Snapshot = { width: list.offsetWidth, rows, surfaceHeight: surface?.offsetHeight ?? 0, instant };
    const prev = last.current;
    last.current = next;
    if (!prev || instant || prev.instant || next.width === 0 || prev.width !== next.width) return;

    for (const [el, box] of rows) {
      const old = prev.rows.get(el);
      if (!old) {
        el.animate([{ opacity: 0 }, { opacity: 1 }], FADE_IN);
        continue;
      }
      if (old.top === box.top) continue;
      const shift = old.top - box.top + (currentMatrix(el)?.m42 ?? 0);
      if (nearScreen(el, shift)) play(el, `translate3d(0, ${shift}px, 0)`);
    }
    for (const [el, box] of prev.rows) if (!el.isConnected) fadeOut(el, box, list);

    if (surface && prev.surfaceHeight > 0 && prev.surfaceHeight !== next.surfaceHeight) {
      const height = prev.surfaceHeight * (currentMatrix(surface)?.m22 ?? 1);
      play(surface, `scaleY(${height / next.surfaceHeight})`);
    }

    // The page became shorter than its scroll position: glide there instead of jumping
    const scrolled = pageScroller().scrollTop - scrollBefore;
    const page = outermost ? list.closest('main [data-page]') : null;
    if (page && Math.abs(scrolled) > 1) {
      for (const el of [page, document.querySelector('header')]) {
        if (el) play(el, `translate3d(0, ${scrolled + (currentMatrix(el)?.m42 ?? 0)}px, 0)`);
      }
    }
  });

  return (
    <div ref={listRef} data-rows className={`relative ${className}`}>
      {children}
    </div>
  );
}

/** Put the gap between rows in `className` as bottom padding, so it moves with the row. */
export function AnimatedRow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div data-row className={className}>
      {children}
    </div>
  );
}

/** Card that ends with an `AnimatedRows` list: its background follows the rows as they glide. */
export function AnimatedCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div data-card className="relative">
      <div data-card-surface className="surface-card absolute inset-0 origin-top rounded-2xl" />
      <div className={`relative ${className}`}>{children}</div>
    </div>
  );
}
