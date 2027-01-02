import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { haptics } from '@/core/haptics';
import { flingExit, smoothVelocity } from '@/core/motion';
import { closeKeyboard, keyboardInset, safeBottom } from '@/native';
import { glideFrom, keyboardRoomUsed } from '@/hooks/glide';
import { useBackHandler } from '@/hooks/useBackHandler';
import { renderMiddotText } from './MiddotText';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  /** System back / Escape target when it differs from closing; shows no button */
  onBack?: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  headerRight?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  size?: 'auto' | 'tall' | 'full';
  expandable?: boolean;
  /** Pre-warm offscreen after initial paint so first open has 0ms mount/layout delay */
  keepMounted?: boolean;
  /** The content fills the body exactly and never scrolls, also with the keyboard open */
  fill?: boolean;
  /** The keyboard covers the footer instead of lifting it: for long forms, which need the space */
  footerBelowKeyboard?: boolean;
}

const OPEN_MS = 200;
const OPEN_TRANSITION = `transform ${OPEN_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
const SNAP_TRANSITION = 'transform 190ms cubic-bezier(0.22, 1, 0.36, 1)';
const FOOTER_UP = 'transform 160ms cubic-bezier(0.2, 0, 0, 1)';
/** Android's own motion of a closing keyboard, so the footer rides down on it */
const FOOTER_DOWN = 'transform 200ms cubic-bezier(0.4, 0, 1, 1)';
const EXIT_MS = 210;
const EXIT_TRANSITION = `transform ${EXIT_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`;

type SheetStackEntry = {
  id: number;
  onBackOrClose: () => void;
};

let nextSheetId = 1;
const sheetStack: SheetStackEntry[] = [];

// Sheets are portaled as siblings, so DOM order (mount order) used to decide
// which one painted on top: a pre-mounted sheet opened later could appear
// *behind* the sheet that launched it. Each sheet now takes the next layer when
// it opens, so the most recently opened sheet is always on top.
const BASE_Z = 50;
let openLayers = 0;
let listenersAttached = false;

function ensureGlobalListeners() {
  if (listenersAttached || typeof window === 'undefined') return;
  listenersAttached = true;

  window.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    const top = sheetStack[sheetStack.length - 1];
    if (top) {
      e.preventDefault();
      top.onBackOrClose();
    }
  });
}

export function BottomSheet({
  open,
  onClose,
  onBack,
  title,
  subtitle,
  headerRight,
  footer,
  children,
  size = 'auto',
  expandable = false,
  keepMounted = false,
  fill = false,
  footerBelowKeyboard = false,
}: BottomSheetProps) {
  const [rendered, setRendered] = useState(open);
  const [warmed, setWarmed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const footerRef = useRef<HTMLDivElement | null>(null);
  const dismissedByDrag = useRef(false);
  const exitMs = useRef(EXIT_MS);
  const handleDragged = useRef(false);

  // Pre-warm offscreen right after initial paint without slowing cold startup
  useEffect(() => {
    if (!keepMounted || warmed) return;
    const t = window.setTimeout(() => setWarmed(true), 180);
    return () => window.clearTimeout(t);
  }, [keepMounted, warmed]);
  const dragState = useRef<{
    startX: number;
    startY: number;
    lastY: number;
    lastT: number;
    vy: number;
    active: boolean;
    fromHandle: boolean;
    originOffset: number;
    restOffset: number;
  } | null>(null);

  const onBackOrCloseRef = useRef(onBack ?? onClose);
  onBackOrCloseRef.current = onBack ?? onClose;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const openRef = useRef(open);
  openRef.current = open;

  const dismissFocusAndKeyboard = () => {
    // A sheet that opened in the meantime keeps its focus and its keyboard
    const focusedSheet = document.activeElement?.closest('[data-sheet]');
    if (focusedSheet && focusedSheet !== containerRef.current) return;
    closeKeyboard();
    window.getSelection()?.removeAllRanges();
  };

  useEffect(() => {
    return () => {
      if (openRef.current) dismissFocusAndKeyboard();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useBackHandler(open, () => onBackOrCloseRef.current());

  const keyboardWork = useRef(0);
  const openedAt = useRef(0);

  /** Undo everything the keyboard changed. Only while the sheet is off screen, so it never jumps. */
  const resetKeyboardAdjust = () => {
    window.clearTimeout(keyboardWork.current);
    if (sheetRef.current) sheetRef.current.style.height = '';
    footerRef.current?.style.removeProperty('--sheet-kb');
    scrollRef.current?.style.removeProperty('--sheet-kb-pad');
  };

  const expandedRef = useRef(expanded);
  expandedRef.current = expanded;

  // When the soft keyboard opens while an input inside this sheet is focused,
  // scroll the sheet body ONLY if the focused input is actually covered by the keyboard.
  // The footer moves at once (a transform); layout work waits until the sheet does not slide.
  // A closing sheet is frozen: nothing in it changes until it is off screen.
  useEffect(() => {
    if (!open) return;
    const frozen = () => !openRef.current || dismissedByDrag.current;
    const liftFooter = (px: number) => {
      const footerEl = footerRef.current;
      if (!footerEl) return;
      footerEl.style.transition = px > 0 ? FOOTER_UP : FOOTER_DOWN;
      footerEl.style.setProperty('--sheet-kb', `${px}px`);
    };

    const makeRoom = (px: number) => {
      const sheetEl = sheetRef.current;
      const scrollEl = scrollRef.current;
      if (!sheetEl || !scrollEl || frozen()) return;
      // Lock the height first, so the extra scroll room below never resizes an auto-height sheet
      if (size === 'auto' && !expandable && !sheetEl.style.height) {
        sheetEl.style.height = `${sheetEl.offsetHeight}px`;
      }
      scrollEl.style.setProperty('--sheet-kb-pad', `${px}px`);

      const active = document.activeElement;
      if (!(active instanceof HTMLElement) || !scrollEl.contains(active)) return;
      // Sheet and footer can still be moving: compare the places where both will rest
      const restTop = window.innerHeight - sheetEl.offsetHeight + (expandedRef.current ? 0 : getRestOffset());
      const stillToMove = sheetEl.getBoundingClientRect().top - restTop;
      const bottom = active.getBoundingClientRect().bottom - stillToMove;
      const visibleBottom = window.innerHeight - safeBottom() - px - (footerBelowKeyboard ? 0 : (footerRef.current?.offsetHeight ?? 0)) - 24;
      if (bottom > visibleBottom) scrollEl.scrollBy({ top: bottom - visibleBottom, behavior: 'smooth' });
    };

    const removeRoom = () => {
      const scrollEl = scrollRef.current;
      if (!scrollEl || frozen()) return;
      const scrolled = scrollEl.scrollTop;
      if (sheetRef.current) sheetRef.current.style.height = '';
      scrollEl.style.removeProperty('--sheet-kb-pad');
      // What was scrolled into the room for the keyboard glides back instead of jumping
      const moved = scrolled - scrollEl.scrollTop;
      if (moved > 1) {
        for (const el of scrollEl.children) glideFrom(el, `translate3d(0, ${-moved}px, 0)`);
      }
    };

    const onKeyboard = (px: number) => {
      const scrollEl = scrollRef.current;
      if (!scrollEl || frozen()) return;
      const active = document.activeElement;
      const focusInside = Boolean(containerRef.current?.contains(active));
      // The keyboard of a popover or of a sheet above this one
      if (px > 0 && !focusInside) return;
      window.clearTimeout(keyboardWork.current);
      liftFooter(px);
      if (px > 0) {
        const slideLeft = OPEN_MS + 20 - (performance.now() - openedAt.current);
        keyboardWork.current = window.setTimeout(() => makeRoom(px), Math.max(40, slideLeft));
        return;
      }
      if (focusInside && active instanceof HTMLElement) active.blur();
      if (!scrollEl.style.getPropertyValue('--sheet-kb-pad')) return;
      if (keyboardRoomUsed(scrollEl) > 1) removeRoom();
      else keyboardWork.current = window.setTimeout(removeRoom, 320); // nobody sees it: after the motion
    };

    const onKb = (e: Event) => onKeyboard((e as CustomEvent<number>).detail ?? 0);
    const onFocusIn = () => {
      const px = keyboardInset();
      if (px > 0) onKeyboard(px);
    };
    liftFooter(keyboardInset());
    window.addEventListener('joule-keyboard', onKb);
    const scrollEl = scrollRef.current;
    scrollEl?.addEventListener('focusin', onFocusIn);
    return () => {
      window.clearTimeout(keyboardWork.current);
      window.removeEventListener('joule-keyboard', onKb);
      scrollEl?.removeEventListener('focusin', onFocusIn);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, Boolean(footer)]);

  const baseHeightRatio =
    size === 'full'
      ? 0.93
      : size === 'tall'
        ? 0.88
        : 0.84;

  const getRestOffset = () => {
    if (!expandable || typeof window === 'undefined') return 0;
    return Math.round(window.innerHeight * (1 - baseHeightRatio));
  };

  // Mount synchronously when opening so there is zero React frame delay
  if (open && !rendered) {
    setRendered(true);
    setExpanded(false);
  }

  const isMounted = open || rendered || (keepMounted && warmed);

  // Drive enter/exit purely via GPU transform + opacity transitions (never re-triggering keyframes)
  useLayoutEffect(() => {
    if (!isMounted) return;
    const container = containerRef.current;
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (!sheet || !backdrop) return;

    if (open) {
      dismissedByDrag.current = false;
      container?.removeAttribute('data-leaving');
      openedAt.current = performance.now();
      resetKeyboardAdjust();
      // A pre-warmed sheet keeps its old scroll position; every opening starts at the top
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
      const targetY = expanded ? 0 : getRestOffset();

      if (container) {
        container.style.visibility = 'visible';
        container.style.pointerEvents = 'auto';
      }

      // If newly mounted (not pre-warmed offscreen), commit initial offscreen transform synchronously
      if (!rendered || sheet.style.transform !== 'translate3d(0, 100%, 0)') {
        sheet.style.transition = 'none';
        sheet.style.transform = 'translate3d(0, 100%, 0)';
        backdrop.style.transition = 'none';
        backdrop.style.opacity = '0';
        void sheet.offsetHeight;
      }

      sheet.style.transition = OPEN_TRANSITION;
      sheet.style.transform = `translate3d(0, ${targetY}px, 0)`;
      backdrop.style.transition = 'opacity 170ms ease-out';
      backdrop.style.opacity = '1';
      return;
    }

    // Initial pre-warm offscreen state (never opened yet)
    if (!rendered) {
      sheet.style.transition = 'none';
      sheet.style.transform = 'translate3d(0, 100%, 0)';
      backdrop.style.transition = 'none';
      backdrop.style.opacity = '0';
      if (container) {
        container.style.visibility = 'hidden';
        container.style.pointerEvents = 'none';
      }
      return;
    }

    // Closing — a sheet that was swiped away did all of this at the release
    if (!dismissedByDrag.current) {
      dismissFocusAndKeyboard();
      exitMs.current = EXIT_MS;
      sheet.style.transition = EXIT_TRANSITION;
      sheet.style.transform = 'translate3d(0, 100%, 0)';
      backdrop.style.transition = `opacity ${EXIT_MS}ms ease-out`;
      backdrop.style.opacity = '0';
    }

    const t = window.setTimeout(() => {
      setRendered(false);
      setExpanded(false);
      dismissedByDrag.current = false;
      if (keepMounted && container) {
        container.style.visibility = 'hidden';
        container.style.pointerEvents = 'none';
        resetKeyboardAdjust();
      }
    }, exitMs.current);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isMounted]);

  // Smoothly transition when expanded toggles via tap on handle
  useEffect(() => {
    if (!open || !rendered || !expandable) return;
    const sheet = sheetRef.current;
    if (!sheet || dragState.current?.active) return;
    const targetY = expanded ? 0 : getRestOffset();
    sheet.style.transition = SNAP_TRANSITION;
    sheet.style.transform = `translate3d(0, ${targetY}px, 0)`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expanded]);

  // Stack above every sheet that is already open (see BASE_Z note)
  useLayoutEffect(() => {
    if (!open) return;
    const layer = ++openLayers;
    if (containerRef.current) containerRef.current.style.zIndex = String(BASE_Z + layer);
    return () => {
      openLayers = Math.max(0, openLayers - 1);
    };
  }, [open]);

  // Register in shared sheet stack for Escape key
  useEffect(() => {
    if (!open) return;
    ensureGlobalListeners();
    const entry: SheetStackEntry = {
      id: nextSheetId++,
      onBackOrClose: () => onBackOrCloseRef.current(),
    };
    sheetStack.push(entry);
    return () => {
      const idx = sheetStack.findIndex((s) => s.id === entry.id);
      if (idx !== -1) sheetStack.splice(idx, 1);
    };
  }, [open]);

  // React touch listeners are passive and cannot claim a touch, so bind these directly
  const bodyTouchRef = useRef<{
    start: (e: TouchEvent) => void;
    move: (e: TouchEvent) => void;
    end: (e: TouchEvent) => void;
  } | null>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (!isMounted || !el) return;
    const start = (e: TouchEvent) => bodyTouchRef.current?.start(e);
    const move = (e: TouchEvent) => bodyTouchRef.current?.move(e);
    const end = (e: TouchEvent) => bodyTouchRef.current?.end(e);
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end, { passive: true });
    el.addEventListener('touchcancel', end, { passive: true });
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, [isMounted]);

  if (!isMounted) return null;

  const heightCls = expandable
    ? 'h-[100dvh]'
    : size === 'full'
      ? 'h-[93dvh]'
      : size === 'tall'
        ? 'h-[88dvh]'
        : 'min-h-[62dvh] max-h-[84dvh]';

  /** Where the sheet is right now, so grabbing it mid-animation never makes it jump */
  const currentOffset = (fallback: number) => {
    const t = sheetRef.current && getComputedStyle(sheetRef.current).transform;
    return t && t !== 'none' ? new DOMMatrix(t).m42 : fallback;
  };

  const applyDragY = (y: number, restOffset: number) => {
    const sheet = sheetRef.current;
    if (sheet) {
      sheet.style.transition = 'none';
      sheet.style.transform = `translate3d(0, ${y}px, 0)`;
    }
    const backdrop = backdropRef.current;
    if (backdrop) {
      backdrop.style.transition = 'none';
      const overRest = Math.max(0, y - restOffset);
      backdrop.style.opacity = String(Math.max(0, 1 - overRest / 320));
    }
  };

  /** `releasedAt` is the event's own time: handlers can run late and in bursts */
  const finishDrag = (releasedAt: number) => {
    const s = dragState.current;
    dragState.current = null;
    if (!s || !s.active) return;

    const rawDy = s.lastY - s.startY;
    const currentY = Math.max(0, s.originOffset + rawDy);
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;

    const overRest = currentY - s.restOffset;

    // 1. Dismiss if pulled well below resting position or flicked down fast
    if (overRest > 68 || (overRest > 16 && s.vy > 0.45) || (!expandable && s.vy > 0.45 && rawDy > 20)) {
      dismissedByDrag.current = true;
      containerRef.current?.setAttribute('data-leaving', '');
      haptics.tap();
      // A finger that paused before lifting has no fling speed left
      const velocity = releasedAt - s.lastT > 80 ? 0 : s.vy;
      const { ms, easing } = flingExit((sheet?.offsetHeight ?? 600) - currentY, velocity);
      if (sheet) {
        sheet.style.transition = `transform ${ms}ms ${easing}`;
        sheet.style.transform = 'translate3d(0, 100%, 0)';
      }
      if (backdrop) {
        backdrop.style.transition = `opacity ${ms}ms linear`;
        backdrop.style.opacity = '0';
      }
      // Closing re-renders the app, which can block for many frames: finish the slide first
      requestAnimationFrame(() => dismissFocusAndKeyboard());
      window.setTimeout(() => {
        exitMs.current = 0;
        onCloseRef.current();
      }, ms);
      return;
    }

    // 2. Expand / collapse snap for expandable sheets
    if (expandable) {
      const midpoint = s.restOffset * 0.5;
      const shouldExpand =
        s.vy < -0.35 ? true : s.vy > 0.35 ? false : currentY < midpoint;

      if (shouldExpand !== expanded) {
        haptics.tap();
        setExpanded(shouldExpand);
      }
      const targetY = shouldExpand ? 0 : s.restOffset;
      if (sheet) {
        sheet.style.transition = SNAP_TRANSITION;
        sheet.style.transform = `translate3d(0, ${targetY}px, 0)`;
      }
      if (backdrop) {
        backdrop.style.transition = 'opacity 180ms ease-out';
        backdrop.style.opacity = '1';
      }
      return;
    }

    // 3. Snap back to resting position
    if (sheet) {
      sheet.style.transition = SNAP_TRANSITION;
      sheet.style.transform = 'translate3d(0, 0, 0)';
    }
    if (backdrop) {
      backdrop.style.transition = 'opacity 180ms ease-out';
      backdrop.style.opacity = '1';
    }
  };

  const onHandlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dismissedByDrag.current || (e.target as HTMLElement).closest('button')) return;
    handleDragged.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
    const restOffset = getRestOffset();
    const originOffset = currentOffset(expandable && !expanded ? restOffset : 0);
    dragState.current = {
      startX: e.clientX,
      startY: e.clientY,
      lastY: e.clientY,
      lastT: e.timeStamp,
      vy: 0,
      active: true,
      fromHandle: true,
      originOffset,
      restOffset,
    };
  };

  const onHandlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = dragState.current;
    if (!s) return;
    const now = e.timeStamp;
    const dt = Math.max(1, now - s.lastT);
    s.vy = smoothVelocity(s.vy, e.clientY - s.lastY, dt);
    s.lastY = e.clientY;
    s.lastT = now;

    const rawDy = e.clientY - s.startY;
    if (Math.abs(rawDy) > 6) handleDragged.current = true;

    const nextY = Math.max(0, s.originOffset + rawDy);
    applyDragY(nextY, s.restOffset);
  };

  // Pull-down from anywhere in the body, only when the list is already at its top
  const onBodyTouchStart = (e: TouchEvent) => {
    dragState.current = null;
    const el = scrollRef.current;
    const touch = e.touches[0];
    if (dismissedByDrag.current || !el || !touch || e.touches.length > 1 || el.scrollTop > 0) return;
    // Lists inside the body (dropdowns, calendar years) keep their own scrolling
    for (let n = e.target as HTMLElement | null; n && n !== el; n = n.parentElement) {
      if (n.scrollHeight > n.clientHeight && /auto|scroll/.test(getComputedStyle(n).overflowY)) return;
    }
    const restOffset = getRestOffset();
    dragState.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      lastY: touch.clientY,
      lastT: e.timeStamp,
      vy: 0,
      active: false,
      fromHandle: false,
      originOffset: currentOffset(expandable && !expanded ? restOffset : 0),
      restOffset,
    };
  };

  const onBodyTouchMove = (e: TouchEvent) => {
    const s = dragState.current;
    const touch = e.touches[0];
    if (!s || s.fromHandle || !touch) return;
    if (!s.active) {
      const dx = Math.abs(touch.clientX - s.startX);
      const dy = touch.clientY - s.startY;
      if (dx < 3 && Math.abs(dy) < 3) return;
      // Upward or sideways: a normal scroll or row swipe owns this touch
      if (dy <= dx || !e.cancelable) {
        dragState.current = null;
        return;
      }
      s.active = true;
      s.startY = touch.clientY;
      s.originOffset = currentOffset(s.originOffset);
    }
    // Claim the touch, or the browser starts its own scroll and slows these events down
    if (e.cancelable) e.preventDefault();
    const now = e.timeStamp;
    s.vy = smoothVelocity(s.vy, touch.clientY - s.lastY, Math.max(1, now - s.lastT));
    s.lastY = touch.clientY;
    s.lastT = now;
    applyDragY(Math.max(0, s.originOffset + (touch.clientY - s.startY)), s.restOffset);
  };
  bodyTouchRef.current = { start: onBodyTouchStart, move: onBodyTouchMove, end: (e) => finishDrag(e.timeStamp) };

  const content = (
    <div
      ref={containerRef}
      data-sheet
      aria-hidden={!open}
      style={{ margin: 0 }}
      className={`fixed inset-0 z-50 m-0! flex items-end justify-center ${expandable ? 'pt-0' : 'pt-6'}`}
    >
      <div
        ref={backdropRef}
        onPointerDown={(e) => {
          e.preventDefault();
          onClose();
        }}
        style={{ willChange: 'opacity', touchAction: 'none' }}
        className="fixed inset-0 bg-black/72"
      />

      <div
        ref={sheetRef}
        style={{
          willChange: 'transform',
          backfaceVisibility: 'hidden',
          contain: 'layout style',
          backgroundImage:
            'linear-gradient(180deg, rgba(255,255,255,0.045) 0%, rgba(255,255,255,0) 120px)',
        }}
        className={`relative z-10 flex max-h-full w-full max-w-lg flex-col bg-canvas shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_-14px_38px_rgba(0,0,0,0.58)] ${
          expanded ? 'rounded-t-none pt-[env(safe-area-inset-top)]' : 'rounded-t-3xl'
        } ${footer || fill ? 'pb-[var(--safe-bottom)]' : ''} ${heightCls}`}
      >
        {/* Sticky swipe handle + header zone */}
        <div
          onPointerDown={onHandlePointerDown}
          onPointerMove={onHandlePointerMove}
          onPointerUp={(e) => finishDrag(e.timeStamp)}
          onPointerCancel={(e) => finishDrag(e.timeStamp)}
          style={{ touchAction: 'none' }}
          className="shrink-0 cursor-grab select-none active:cursor-grabbing"
        >
          <div
            onClick={() => {
              if (!expandable || handleDragged.current) return;
              haptics.tap();
              setExpanded((v) => !v);
            }}
            className={`flex justify-center pt-3 ${headerRight && !title ? 'pb-7' : 'pb-2'}`}
          >
            <div
              className={`rounded-full transition-all duration-150 ${
                expandable
                  ? expanded
                    ? 'h-1.5 w-12 bg-white/35'
                    : 'h-1.5 w-11 bg-white/28'
                  : 'h-1 w-10 bg-white/22'
              }`}
            />
          </div>

          {/* Without a title the button sits beside the handle and needs no row of its own */}
          {headerRight && !title && <div className="absolute top-3 right-4">{headerRight}</div>}

          {title && (
            <div className="flex items-center justify-between gap-2 px-3.5 pt-0.5 pb-3">
              {/* Title and subtitle share one line when they fit. Long names wrap: never cut them off */}
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                <h2 dir="auto" className="max-w-full text-[0.95rem] leading-snug font-semibold text-pretty break-words text-white">
                  {renderMiddotText(title)}
                </h2>
                {subtitle && (
                  <p dir="auto" className="max-w-full text-[0.76rem] leading-snug break-words text-zinc-400">
                    {renderMiddotText(subtitle, 'text-zinc-600')}
                  </p>
                )}
              </div>
              {headerRight && <div className="flex shrink-0 items-center gap-1.5">{headerRight}</div>}
            </div>
          )}
        </div>

        <div
          ref={scrollRef}
          data-sheet-body
          style={{
            overscrollBehaviorY: 'contain',
            WebkitOverflowScrolling: 'touch',
            paddingBottom: fill
              ? '0.75rem'
              : footer
              ? 'calc(1rem + var(--sheet-kb-pad, 0px))'
              : expandable && !expanded
                ? `calc(${Math.round((1 - baseHeightRatio) * 100)}dvh + 1.5rem + var(--safe-bottom) + var(--sheet-kb-pad, 0px))`
                : 'calc(1.5rem + var(--safe-bottom) + var(--sheet-kb-pad, 0px))',
          }}
          className={`no-scrollbar min-h-0 flex-1 px-3.5 pt-1 ${fill ? 'overflow-hidden' : 'overflow-y-auto'}`}
        >
          {children}
        </div>

        {footer && (
          <div
            ref={footerRef}
            data-sheet-footer
            style={{
              // It has nothing to scroll, so the browser would scroll the page behind the sheet
              touchAction: 'none',
              transform:
                expandable && !expanded
                  ? `translate3d(0, calc(-1 * (${Math.round((1 - baseHeightRatio) * 100)}dvh + var(--sheet-kb, 0px))), 0)`
                  : footerBelowKeyboard
                    ? undefined
                    : 'translate3d(0, calc(-1 * var(--sheet-kb, 0px)), 0)',
              transition: FOOTER_UP,
              willChange: 'transform',
              backfaceVisibility: 'hidden',
            }}
            className="relative z-20 shrink-0 border-t border-white/[0.08] after:absolute after:inset-x-0 after:top-full after:h-[calc(var(--safe-bottom)+3rem)] after:bg-canvas bg-canvas px-3.5 pt-2.5 pb-3 shadow-[0_-8px_22px_rgba(0,0,0,0.34)]"
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  const portalTarget =
    typeof document !== 'undefined'
      ? (document.getElementById('joule-portal-root') ?? document.body)
      : null;

  return portalTarget ? createPortal(content, portalTarget) : content;
}
