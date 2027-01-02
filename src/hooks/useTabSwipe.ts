import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { glideFrom } from './glide';
import { pageScroller } from './pageScroller';
import { listenSideDrag, slideMs, SLIDE_EASING, SLIDE_TAP_MS, swipeCommits } from './sideDrag';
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
const GAP = 48;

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
    track.style.transition = `transform ${ms}ms ${SLIDE_EASING}`;
    track.style.transform = `translate3d(${x}px, 0, 0)`;
    const top = header();
    if (!target && lifted.current && top) {
      top.animate([{ transform: 'none' }, { transform: `translate3d(0, ${-Math.min(lifted.current, top.offsetHeight)}px, 0)` }], {
        duration: ms,
        easing: SLIDE_EASING,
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
    if (tab === ctx.nextTab) return settle('next', SLIDE_TAP_MS);
    if (tab === ctx.prevTab) return settle('prev', SLIDE_TAP_MS);
    settling.current = true;
    ctx.onPending(tab);
    const to = ctx.tabs.indexOf(tab);
    setGuest({ tab, side: to >= 0 && to < ctx.tabs.indexOf(ctx.activeTab) ? 'prev' : 'next' });
  };

  // The guest is in the page now: slide it in
  useLayoutEffect(() => {
    if (!guest) return;
    void trackRef.current?.offsetHeight;
    settle(guest.side, SLIDE_TAP_MS);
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
    let width = 0;
    return listenSideDrag(el, {
      accept: (target) => {
        const ctx = context.current;
        if (ctx.disabled || settling.current || (!ctx.prevTab && !ctx.nextTab)) return false;
        return !(
          target?.closest('input, textarea, select, [data-no-tab-swipe="true"], [role="slider"]') ||
          scrollsSideways(target?.closest('[data-scroll-x]'))
        );
      },
      start: (dx) => {
        const track = trackRef.current;
        if (!track || !(dx < 0 ? context.current.nextTab : context.current.prevTab)) return false;
        width = track.clientWidth;
        lift();
        return true;
      },
      move: (dx) => {
        const track = trackRef.current;
        if (!track) return;
        const ctx = context.current;
        const step = width + GAP;
        const x = Math.max(ctx.nextTab ? -step : 0, Math.min(ctx.prevTab ? step : 0, dx));
        track.style.transition = 'none';
        track.style.transform = `translate3d(${x}px, 0, 0)`;
      },
      end: (dx, fast) => {
        const side: Side = dx < 0 ? 'next' : 'prev';
        const target = side === 'next' ? context.current.nextTab : context.current.prevTab;
        const commit = Boolean(target) && swipeCommits(dx, width, fast);
        const step = width + GAP;
        record.current = true;
        settle(commit ? side : null, slideMs(commit ? step - Math.abs(dx) : Math.abs(dx), step));
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  return { mainRef, trackRef, prevTab, nextTab, slideTo };
}
