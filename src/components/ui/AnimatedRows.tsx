import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { glideFrom, glidingMatrix, holdStill } from '@/hooks/glide';
import { pageScroller, pageViewport } from '@/hooks/pageScroller';

const FADE_IN: KeyframeAnimationOptions = { duration: 180, delay: 60, easing: 'ease-out', fill: 'backwards' };
const FADE_OUT: KeyframeAnimationOptions = { duration: 170, easing: 'ease-out', fill: 'forwards' };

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
  const scroller = () => listRef.current?.closest('[data-sheet-body]') ?? pageScroller();
  const scrollBefore = scroller().scrollTop;

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const outermost = !list.parentElement?.closest('[data-rows]');
    const surface = outermost
      ? list.closest('[data-card]')?.querySelector<HTMLElement>(':scope > [data-card-surface]')
      : null;

    const listTop = list.getBoundingClientRect().top;
    const rows = new Map<HTMLElement, Box>();
    for (const el of list.children) {
      if (el instanceof HTMLElement && el.hasAttribute('data-row')) {
        // Not `offsetTop`: whole pixels make the row start beside its old place
        const { top, width } = el.getBoundingClientRect();
        rows.set(el, { top: top - listTop - (glidingMatrix(el)?.m42 ?? 0), left: el.offsetLeft, width });
      }
    }
    const surfaceScale = (surface && glidingMatrix(surface)?.m22) ?? 1;
    const surfaceHeight = (surface?.getBoundingClientRect().height ?? 0) / surfaceScale;
    const next: Snapshot = { width: list.offsetWidth, rows, surfaceHeight, instant };
    const prev = last.current;
    last.current = next;
    if (!prev || instant || prev.instant || next.width === 0 || prev.width !== next.width) return;

    // The page became shorter than its scroll position: it glides there instead of jumping.
    // `main` and not the page in it: `main` cuts off what moves past its top edge.
    const scrolled = scroller().scrollTop - scrollBefore;
    const sheetBody = list.closest('[data-sheet-body]');
    const moving: Element[] =
      Math.abs(scrolled) < 0.5
        ? []
        : sheetBody
          ? [...sheetBody.children]
          : list.closest('[data-active]')
            ? [...document.querySelectorAll('main, header')]
            : [];
    const pageShift = moving[0] ? scrolled + (glidingMatrix(moving[0])?.m42 ?? 0) : 0;

    for (const [el, box] of rows) {
      const old = prev.rows.get(el);
      if (!old) {
        el.animate([{ opacity: 0 }, { opacity: 1 }], FADE_IN);
        continue;
      }
      if (Math.abs(old.top - box.top) < 0.05) continue;
      const shift = old.top - box.top + (glidingMatrix(el)?.m42 ?? 0);
      if (nearScreen(el, shift)) glideFrom(el, `translate3d(0, ${shift}px, 0)`);
    }
    for (const [el, box] of prev.rows) {
      if (el.isConnected) continue;
      fadeOut(el, box, list);
      // It fades where it was, not on its way down with the page
      if (pageShift) holdStill(el, pageShift);
    }

    if (surface && prev.surfaceHeight > 0 && prev.surfaceHeight !== next.surfaceHeight) {
      glideFrom(surface, `scaleY(${(prev.surfaceHeight * surfaceScale) / next.surfaceHeight})`);
    }

    // Once for the whole page, after the lists inside this one measured with the old motion
    if (outermost && pageShift) {
      for (const el of moving) glideFrom(el, `translate3d(0, ${pageShift}px, 0)`);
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
export function AnimatedCard({
  children,
  className = '',
  surface = 'surface-card',
}: {
  children: ReactNode;
  className?: string;
  surface?: string;
}) {
  return (
    <div data-card className="relative">
      <div data-card-surface className={`${surface} absolute inset-0 origin-top rounded-2xl`} />
      <div className={`relative ${className}`}>{children}</div>
    </div>
  );
}
