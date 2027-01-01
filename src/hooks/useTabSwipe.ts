import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { glideFrom } from './glide';
import { pageScroller } from './pageScroller';
import type { NavTabId } from '@/types/navigation';

interface TabSwipeOptions {
  /** True once the neighbor pages are on screen too */
  ready: boolean;
  activeTab: NavTabId;
  /** The dock, in order */
  tabs: NavTabId[];
  /** While a sheet is open or the dock is being edited */
  disabled: boolean;
  /** The page that slides in, before it becomes the active one */
  onPending: (tab: NavTabId | null) => void;
  onNavigate: (tab: NavTabId, recordHistory?: boolean) => void;
}

type Side = 'prev' | 'next';
const EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
const GAP = 48;
const TAP_MS = 260;

/** A line of tiles that is longer than the screen keeps the sideways swipe for itself */
const scrollsSideways = (el: Element | null | undefined): boolean =>
  Boolean(el && el.scrollWidth > el.clientWidth + 1);

/**
 * The pages lie side by side on a track. A swipe drags the track; a tap in the dock slides it.
 * The track moves by refs only, so a drag causes no render.
 */
export function useTabSwipe(options: TabSwipeOptions): {
  mainRef: RefObject<HTMLElement | null>;
  trackRef: RefObject<HTMLDivElement | null>;
  prevTab: NavTabId | null;
  nextTab: NavTabId | null;
  /** Slides to any page, as if it were the one beside this one */
  slideTo: (tab: NavTabId, recordHistory?: boolean) => void;
} {
  const { ready, activeTab, tabs } = options;
  const mainRef = useRef<HTMLElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  /** A page that is not beside this one takes the place of the neighbor while it slides in */
  const [visitor, setGuest] = useState<{ tab: NavTabId; side: Side } | null>(null);
  // It is this page now; the state follows in the layout effect
  const guest = visitor?.tab === activeTab ? null : visitor;
  const settling = useRef(false);
  const queued = useRef<{ tab: NavTabId; recordHistory: boolean } | null>(null);
  const record = useRef(true);
  /** How far the page was scrolled when it left its normal place; see `lift` */
  const lifted = useRef(0);

  const index = tabs.indexOf(activeTab);
  const prevTab = guest?.side === 'prev' ? guest.tab : ((index > 0 && tabs[index - 1]) || null);
  const nextTab = guest?.side === 'next' ? guest.tab : ((index >= 0 && tabs[index + 1]) || null);

  const context = useRef({ ...options, prevTab, nextTab });
  context.current = { ...options, prevTab, nextTab };

  const header = () => document.querySelector<HTMLElement>('header');
  const page = () => trackRef.current?.querySelector<HTMLElement>(':scope > [data-active]');

  /**
   * Every page opens at its top, under the header. A page that is scrolled first trades its scroll
   * position for an offset, which looks the same, and the header slides back in. From there the
   * motion is equal for every scroll depth.
   */
  const lift = () => {
    const scrolled = pageScroller().scrollTop;
    const el = page();
    const top = header();
    if (lifted.current || scrolled < 1 || !el || !top) return;
    lifted.current = scrolled;
    el.style.translate = `0 ${-scrolled}px`;
    mainRef.current?.style.setProperty('overflow-y', 'visible');
    top.dataset.over = '';
    pageScroller().scrollTop = 0;
    glideFrom(top, `translate3d(0, ${-Math.min(scrolled, top.offsetHeight)}px, 0)`);
  };

  const unlift = (restoreScroll: boolean) => {
    const scrolled = lifted.current;
    lifted.current = 0;
    if (!scrolled) return;
    for (const el of trackRef.current?.children ?? []) (el as HTMLElement).style.translate = '';
    mainRef.current?.style.removeProperty('overflow-y');
    delete header()?.dataset.over;
    if (restoreScroll) pageScroller().scrollTop = scrolled;
  };

  const clearTrack = () => {
    const track = trackRef.current;
    if (!track) return;
    track.style.transition = 'none';
    track.style.transform = '';
  };

  /** Moves the track to its end place. Without a side it goes back to the page it came from. */
  const settle = (side: Side | null, ms: number) => {
    const track = trackRef.current;
    const ctx = context.current;
    const target = side === 'prev' ? ctx.prevTab : side === 'next' ? ctx.nextTab : null;
    if (!track) {
      if (target) ctx.onNavigate(target, record.current);
      return;
    }
    settling.current = true;
    const step = track.clientWidth + GAP;
    const x = target ? (side === 'next' ? -step : step) : 0;
    track.style.transition = `transform ${ms}ms ${EASING}`;
    track.style.transform = `translate3d(${x}px, 0, 0)`;
    const top = header();
    if (!target && lifted.current && top) {
      top.animate([{ transform: 'none' }, { transform: `translate3d(0, ${-Math.min(lifted.current, top.offsetHeight)}px, 0)` }], {
        duration: ms,
        easing: EASING,
      });
    }
    if (target) ctx.onPending(target);

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      track.removeEventListener('transitionend', onEnd);
      if (target) {
        context.current.onNavigate(target, record.current);
        return;
      }
      settling.current = false;
      clearTrack();
      unlift(true);
      context.current.onPending(null);
    };
    const onEnd = (e: TransitionEvent) => e.target === track && finish();
    track.addEventListener('transitionend', onEnd);
    window.setTimeout(finish, ms + 40);
  };

  const slideTo = (tab: NavTabId, recordHistory = true) => {
    const ctx = context.current;
    if (settling.current) {
      queued.current = { tab, recordHistory };
      return;
    }
    record.current = recordHistory;
    if (tab === ctx.activeTab || !ctx.ready) return ctx.onNavigate(tab, recordHistory);
    lift();
    if (tab === ctx.nextTab) return settle('next', TAP_MS);
    if (tab === ctx.prevTab) return settle('prev', TAP_MS);
    settling.current = true;
    ctx.onPending(tab);
    const to = ctx.tabs.indexOf(tab);
    setGuest({ tab, side: to >= 0 && to < ctx.tabs.indexOf(ctx.activeTab) ? 'prev' : 'next' });
  };

  // The guest is in the page now: slide it in
  useLayoutEffect(() => {
    if (!guest) return;
    void trackRef.current?.offsetHeight;
    settle(guest.side, TAP_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guest]);

  // The new page is in place: put the track back in the same frame
  useLayoutEffect(() => {
    clearTrack();
    unlift(false);
    // Every tab opens at its top; keeping the old offset can land past the end of a shorter page
    pageScroller().scrollTop = 0;
    settling.current = false;
    setGuest(null);
    const next = queued.current;
    queued.current = null;
    if (next && next.tab !== activeTab) slideTo(next.tab, next.recordHistory);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    let swipe: {
      startX: number;
      startY: number;
      lastX: number;
      lastT: number;
      vx: number;
      horizontal: boolean;
      width: number;
    } | null = null;

    const onTouchStart = (e: TouchEvent) => {
      const ctx = context.current;
      swipe = null;
      const touch = e.touches[0];
      if (e.touches.length !== 1 || !touch || ctx.disabled || settling.current) return;
      if (!ctx.prevTab && !ctx.nextTab) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest('input, textarea, select, [data-no-tab-swipe="true"], [role="slider"]') ||
        scrollsSideways(target?.closest('[data-scroll-x]'))
      ) {
        return;
      }
      swipe = {
        startX: touch.clientX,
        startY: touch.clientY,
        lastX: touch.clientX,
        lastT: performance.now(),
        vx: 0,
        horizontal: false,
        width: 0,
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      const s = swipe;
      const touch = e.touches[0];
      if (!s || !touch || e.touches.length !== 1) return;
      const ctx = context.current;
      const track = trackRef.current;
      // A food being dragged in the timeline owns this touch
      if (e.defaultPrevented || !track) {
        swipe = null;
        return;
      }
      const dx = touch.clientX - s.startX;

      if (!s.horizontal) {
        const dy = Math.abs(touch.clientY - s.startY);
        if (dy > 10 && dy >= Math.abs(dx) * 0.85) {
          swipe = null;
        } else if (Math.abs(dx) >= 12 && Math.abs(dx) > dy * 1.35) {
          if (!(dx < 0 ? ctx.nextTab : ctx.prevTab)) {
            swipe = null;
            return;
          }
          s.horizontal = true;
          s.width = track.clientWidth;
          s.startX = touch.clientX;
          s.lastX = touch.clientX;
          s.lastT = performance.now();
          lift();
        }
        return;
      }

      // Prevent browser vertical scroll / gesture cancellation once the swipe is sideways
      if (e.cancelable) e.preventDefault();
      const now = performance.now();
      s.vx = s.vx * 0.4 + ((touch.clientX - s.lastX) / Math.max(1, now - s.lastT)) * 0.6;
      s.lastX = touch.clientX;
      s.lastT = now;
      const step = s.width + GAP;
      const x = Math.max(ctx.nextTab ? -step : 0, Math.min(ctx.prevTab ? step : 0, dx));
      track.style.transition = 'none';
      track.style.transform = `translate3d(${x}px, 0, 0)`;
    };

    const onTouchEnd = () => {
      const s = swipe;
      swipe = null;
      if (!s?.horizontal) return;
      const dx = s.lastX - s.startX;
      const side: Side = dx < 0 ? 'next' : 'prev';
      const fast = side === 'next' ? s.vx < -0.35 : s.vx > 0.35;
      const target = side === 'next' ? context.current.nextTab : context.current.prevTab;
      const commit = Boolean(target) && (Math.abs(dx) >= s.width * 0.25 || fast);
      const step = s.width + GAP;
      const left = commit ? step - Math.abs(dx) : Math.abs(dx);
      record.current = true;
      settle(commit ? side : null, Math.round(85 + Math.min(1, left / step) * 75));
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  return { mainRef, trackRef, prevTab, nextTab, slideTo };
}
