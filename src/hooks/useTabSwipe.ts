import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { haptics } from '@/core/haptics';
import { pageScroller } from './pageScroller';
import type { NavTabId } from '@/types/navigation';

interface TabSwipeOptions {
  /** True once the pages are on screen */
  ready: boolean;
  activeTab: NavTabId;
  prevTab: NavTabId | null;
  nextTab: NavTabId | null;
  /** While a sheet is open or the dock is being edited */
  disabled: boolean;
  /** The page that slides in, before it becomes the active one */
  onPending: (tab: NavTabId | null) => void;
  onNavigate: (tab: NavTabId) => void;
}

/** A line of tiles that is longer than the screen keeps the sideways swipe for itself */
const scrollsSideways = (el: Element | null | undefined): boolean =>
  Boolean(el && el.scrollWidth > el.clientWidth + 1);

/**
 * Sideways swipe between the pages of the dock. The track follows the finger by refs only, so a
 * drag causes no render.
 */
export function useTabSwipe(options: TabSwipeOptions): {
  mainRef: RefObject<HTMLElement | null>;
  trackRef: RefObject<HTMLDivElement | null>;
} {
  const { ready, activeTab } = options;
  const mainRef = useRef<HTMLElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const settlingRef = useRef(false);
  const settleTimerRef = useRef<number | null>(null);
  const swipeState = useRef<{
    startX: number;
    startY: number;
    lastX: number;
    lastT: number;
    vx: number;
    locked: 'none' | 'horizontal' | 'vertical';
    ignored: boolean;
    width: number;
    step: number;
    canLeft: boolean;
    canRight: boolean;
  } | null>(null);
  const context = useRef(options);
  context.current = options;

  // Reset the track in the same frame in which the new page appears
  useLayoutEffect(() => {
    if (trackRef.current) {
      trackRef.current.style.transition = 'none';
      trackRef.current.style.transform = '';
      trackRef.current.style.removeProperty('--neighbor-top');
    }
    // Every tab opens at its top; keeping the old offset can land past the end of a shorter page
    pageScroller().scrollTop = 0;
    settlingRef.current = false;
  }, [activeTab]);

  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;

    const resetTrack = () => {
      if (settleTimerRef.current) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
      settlingRef.current = false;
      swipeState.current = null;
      context.current.onPending(null);
      if (trackRef.current) {
        trackRef.current.style.transition = '';
        trackRef.current.style.transform = '';
        trackRef.current.style.removeProperty('--neighbor-top');
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      const ctx = context.current;
      if (
        e.touches.length !== 1 ||
        ctx.disabled ||
        settlingRef.current
      ) {
        return;
      }
      if (!ctx.prevTab && !ctx.nextTab) return;
      const target = e.target as HTMLElement | null;
      const ignored =
        Boolean(target?.closest('input, textarea, select, [data-no-tab-swipe="true"], [role="slider"]')) ||
        scrollsSideways(target?.closest('[data-scroll-x]'));
      const touch = e.touches[0];
      if (!touch) return;
      const now = performance.now();
      swipeState.current = {
        startX: touch.clientX,
        startY: touch.clientY,
        lastX: touch.clientX,
        lastT: now,
        vx: 0,
        locked: 'none',
        ignored,
        width: 0,
        step: 0,
        canLeft: Boolean(ctx.nextTab),
        canRight: Boolean(ctx.prevTab),
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      const s = swipeState.current;
      if (!s || s.ignored || s.locked === 'vertical' || e.touches.length !== 1) return;
      // A food being dragged in the timeline owns this touch
      if (e.defaultPrevented) {
        swipeState.current = null;
        return;
      }
      const touch = e.touches[0];
      if (!touch) return;
      const dx = touch.clientX - s.startX;
      const dy = touch.clientY - s.startY;

      if (s.locked === 'none') {
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx) * 0.85) {
          s.locked = 'vertical';
          return;
        }
        if (Math.abs(dx) >= 12 && Math.abs(dx) > Math.abs(dy) * 1.35) {
          if ((dx < 0 && !s.canLeft) || (dx > 0 && !s.canRight)) {
            s.locked = 'vertical';
            return;
          }
          const trackWidth = trackRef.current?.clientWidth || el.clientWidth || window.innerWidth || 390;
          s.width = trackWidth;
          s.step = trackWidth + 48;
          s.locked = 'horizontal';
          // The neighbor opens at its top, so slide it in from there even when this page is scrolled
          trackRef.current?.style.setProperty('--neighbor-top', `${pageScroller().scrollTop}px`);
          s.startX = touch.clientX;
          s.lastX = touch.clientX;
          s.lastT = performance.now();
          return;
        } else {
          return;
        }
      }

      // Prevent browser vertical scroll / gesture cancellation once locked horizontal
      if (e.cancelable) e.preventDefault();

      const now = performance.now();
      const dt = Math.max(1, now - s.lastT);
      const instVx = (touch.clientX - s.lastX) / dt;
      s.vx = s.vx * 0.4 + instVx * 0.6;
      s.lastX = touch.clientX;
      s.lastT = now;

      let clamped = dx;
      if (!s.canLeft && clamped < 0) clamped = 0;
      if (!s.canRight && clamped > 0) clamped = 0;
      clamped = Math.max(-s.step, Math.min(s.step, clamped));

      if (trackRef.current) {
        trackRef.current.style.transition = 'none';
        trackRef.current.style.transform = `translate3d(${clamped}px, 0, 0)`;
      }
    };

    const onTouchEnd = () => {
      const s = swipeState.current;
      swipeState.current = null;
      if (!s || s.locked !== 'horizontal') return;

      const ctx = context.current;
      const finalDx = s.lastX - s.startX;
      const dir: 'left' | 'right' = finalDx < 0 ? 'left' : 'right';
      const targetTab = dir === 'left' ? ctx.nextTab : ctx.prevTab;

      const crossedDistance = Math.abs(finalDx) >= s.width * 0.25;
      const crossedVelocity =
        (dir === 'left' && s.vx < -0.35) || (dir === 'right' && s.vx > 0.35);
      const shouldCommit = Boolean(targetTab) && (crossedDistance || crossedVelocity);

      const targetX = shouldCommit ? (dir === 'left' ? -s.step : s.step) : 0;
      const track = trackRef.current;
      if (!track) {
        if (shouldCommit && targetTab) ctx.onNavigate(targetTab);
        return;
      }

      const remaining = Math.abs(targetX - finalDx);
      const duration = Math.round(85 + Math.min(1, remaining / Math.max(1, s.step)) * 75);
      settlingRef.current = true;
      track.style.transition = `transform ${duration}ms cubic-bezier(0.22, 1, 0.36, 1)`;
      track.style.transform = `translate3d(${targetX}px, 0, 0)`;

      const finish = () => {
        track.removeEventListener('transitionend', finish);
        if (settleTimerRef.current) {
          window.clearTimeout(settleTimerRef.current);
          settleTimerRef.current = null;
        }
        if (shouldCommit && targetTab) {
          ctx.onNavigate(targetTab);
        } else {
          resetTrack();
        }
      };

      if (shouldCommit && targetTab) {
        context.current.onPending(targetTab);
        haptics.tap();
      }
      track.addEventListener('transitionend', finish, { once: true });
      settleTimerRef.current = window.setTimeout(finish, duration + 30);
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
  }, [ready]);

  return { mainRef, trackRef };
}
