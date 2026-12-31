import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, X } from 'lucide-react';
import { haptics } from '@/core/haptics';
import { flingExit, smoothVelocity } from '@/core/motion';
import { useBackHandler } from '@/hooks/useBackHandler';
import { renderMiddotText } from './MiddotText';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  onBack?: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  headerRight?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  tall?: boolean;
  size?: 'auto' | 'medium' | 'tall' | 'full';
  expandable?: boolean;
  /** Pre-warm offscreen after initial paint so first open has 0ms mount/layout delay */
  keepMounted?: boolean;
}

const OPEN_TRANSITION = 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)';
const SNAP_TRANSITION = 'transform 190ms cubic-bezier(0.22, 1, 0.36, 1)';
const EXIT_MS = 150;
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
  tall = false,
  size,
  expandable = false,
  keepMounted = false,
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
  const openRef = useRef(open);
  openRef.current = open;

  const dismissFocusAndKeyboard = () => {
    const run = () => {
      const active = document.activeElement;
      if (active instanceof HTMLElement && active !== document.body) {
        active.blur();
      }
      const container = containerRef.current;
      if (container) {
        container.querySelectorAll<HTMLElement>('input, textarea, select').forEach((el) => {
          if (document.activeElement === el) el.blur();
        });
      }
      window.getSelection()?.removeAllRanges();
      (window as Window & { JouleAndroid?: { hideKeyboard?: () => void } }).JouleAndroid?.hideKeyboard?.();
    };
    run();
    window.setTimeout(run, 0);
  };

  useEffect(() => {
    return () => {
      if (openRef.current) {
        dismissFocusAndKeyboard();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useBackHandler(open, () => onBackOrCloseRef.current());

  // When the soft keyboard opens while an input inside this sheet is focused,
  // scroll the sheet body ONLY if the focused input is actually covered by the keyboard.
  // Lock the sheet height first so adding inner scroll padding never causes auto-height sheets to jump.
  useEffect(() => {
    const resetKeyboardAdjust = () => {
      const sheetEl = sheetRef.current;
      const scrollEl = scrollRef.current;
      if (sheetEl && sheetEl.dataset.kbLocked === '1') {
        sheetEl.style.height = '';
        delete sheetEl.dataset.kbLocked;
      }
      if (scrollEl && scrollEl.dataset.kbPad === '1') {
        scrollEl.style.removeProperty('--sheet-kb-pad');
        delete scrollEl.dataset.kbPad;
      }
    };

    if (!open) {
      resetKeyboardAdjust();
      return;
    }

    let prevKbPx = 0;
    const ensureFocusedVisible = (kbPx: number) => {
      if (kbPx <= 0) {
        if (prevKbPx > 0) {
          const active = document.activeElement;
          const container = containerRef.current;
          if (active instanceof HTMLElement && container?.contains(active)) {
            active.blur();
          }
          window.getSelection()?.removeAllRanges();
        }
        prevKbPx = 0;
        resetKeyboardAdjust();
        return;
      }
      prevKbPx = kbPx;
      const scrollEl = scrollRef.current;
      const sheetEl = sheetRef.current;
      if (!scrollEl || !sheetEl) return;

      // Reserve scroll room below the lifted sticky footer (or keyboard) without changing sheet height
      if (sheetEl.dataset.kbLocked !== '1') {
        sheetEl.style.height = `${sheetEl.offsetHeight}px`;
        sheetEl.dataset.kbLocked = '1';
      }
      scrollEl.style.setProperty('--sheet-kb-pad', `${kbPx}px`);
      scrollEl.dataset.kbPad = '1';

      const active = document.activeElement;
      if (!(active instanceof HTMLElement) || !scrollEl.contains(active)) {
        return;
      }
      window.setTimeout(() => {
        const rect = active.getBoundingClientRect();
        const footerEl = footerRef.current;
        const visibleBottom = footerEl
          ? Math.min(window.innerHeight - kbPx, footerEl.getBoundingClientRect().top) - 16
          : window.innerHeight - kbPx - 20;
        if (rect.bottom > visibleBottom) {
          scrollEl.scrollBy({ top: rect.bottom - visibleBottom, behavior: 'smooth' });
        }
      }, 40);
    };
    const onKb = (e: Event) => {
      const kbPx = (e as CustomEvent<number>).detail ?? 0;
      ensureFocusedVisible(kbPx);
    };
    const onFocusIn = (e: FocusEvent) => {
      const kbStr = getComputedStyle(document.documentElement).getPropertyValue('--keyboard-inset');
      const kbPx = parseFloat(kbStr) || 0;
      if (kbPx > 0 && e.target instanceof HTMLElement) {
        ensureFocusedVisible(kbPx);
      }
    };
    window.addEventListener('joule-keyboard', onKb);
    const scrollEl = scrollRef.current;
    scrollEl?.addEventListener('focusin', onFocusIn);
    return () => {
      window.removeEventListener('joule-keyboard', onKb);
      scrollEl?.removeEventListener('focusin', onFocusIn);
      resetKeyboardAdjust();
    };
  }, [open]);

  const resolvedSize = size ?? (tall ? 'tall' : 'auto');
  const baseHeightRatio =
    resolvedSize === 'full'
      ? 0.93
      : resolvedSize === 'tall'
        ? 0.88
        : resolvedSize === 'medium'
          ? 0.76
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

    // Closing — immediately blur any focused input, clear text selection, and dismiss Android keyboard
    dismissFocusAndKeyboard();

    if (!dismissedByDrag.current) {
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

  if (!isMounted) return null;

  const heightCls = expandable
    ? 'h-[100dvh]'
    : resolvedSize === 'full'
      ? 'h-[93dvh]'
      : resolvedSize === 'tall'
        ? 'h-[88dvh]'
        : resolvedSize === 'medium'
          ? 'h-[76dvh]'
          : 'min-h-[62dvh] max-h-[84dvh]';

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

  const finishDrag = () => {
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
      haptics.tap();
      // A finger that paused before lifting has no fling speed left
      const velocity = performance.now() - s.lastT > 80 ? 0 : s.vy;
      const { ms, easing } = flingExit((sheet?.offsetHeight ?? 600) - currentY, velocity);
      exitMs.current = ms;
      if (sheet) {
        sheet.style.transition = `transform ${ms}ms ${easing}`;
        sheet.style.transform = 'translate3d(0, 100%, 0)';
      }
      if (backdrop) {
        backdrop.style.transition = `opacity ${ms}ms linear`;
        backdrop.style.opacity = '0';
      }
      // Let the compositor start the exit before React re-renders the app
      requestAnimationFrame(() => requestAnimationFrame(() => onClose()));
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
    if ((e.target as HTMLElement).closest('button')) return;
    handleDragged.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
    const restOffset = getRestOffset();
    const originOffset = expandable && !expanded ? restOffset : 0;
    dragState.current = {
      startY: e.clientY,
      lastY: e.clientY,
      lastT: performance.now(),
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
    const now = performance.now();
    const dt = Math.max(1, now - s.lastT);
    s.vy = smoothVelocity(s.vy, e.clientY - s.lastY, dt);
    s.lastY = e.clientY;
    s.lastT = now;

    const rawDy = e.clientY - s.startY;
    if (Math.abs(rawDy) > 6) handleDragged.current = true;

    const nextY = Math.max(0, s.originOffset + rawDy);
    applyDragY(nextY, s.restOffset);
  };

  // Smooth pull-down handoff from scroll body when already at scrollTop === 0
  const onBodyTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const el = scrollRef.current;
    if (!el || el.scrollTop > 0) return;
    const touch = e.touches[0];
    if (!touch) return;
    const restOffset = getRestOffset();
    const originOffset = expandable && !expanded ? restOffset : 0;
    dragState.current = {
      startY: touch.clientY,
      lastY: touch.clientY,
      lastT: performance.now(),
      vy: 0,
      active: false,
      fromHandle: false,
      originOffset,
      restOffset,
    };
  };

  const onBodyTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const s = dragState.current;
    if (!s) return;
    const touch = e.touches[0];
    if (!touch) return;
    const dy = touch.clientY - s.startY;
    if (!s.active) {
      if (dy > 8 && (scrollRef.current?.scrollTop ?? 0) <= 0) {
        s.active = true;
        s.startY = touch.clientY;
      } else if (dy < -4) {
        dragState.current = null;
        return;
      } else {
        return;
      }
    }
    const now = performance.now();
    const dt = Math.max(1, now - s.lastT);
    s.vy = smoothVelocity(s.vy, touch.clientY - s.lastY, dt);
    s.lastY = touch.clientY;
    s.lastT = now;

    const nextY = Math.max(0, s.originOffset + (touch.clientY - s.startY));
    applyDragY(nextY, s.restOffset);
  };

  const content = (
    <div
      ref={containerRef}
      aria-hidden={!open}
      style={{ margin: 0 }}
      className={`fixed inset-0 z-50 m-0! flex items-end justify-center ${expandable ? 'pt-0' : 'pt-6'}`}
    >
      <div
        ref={backdropRef}
        onPointerDown={(e) => {
          e.preventDefault();
          dismissFocusAndKeyboard();
          onClose();
        }}
        style={{ willChange: 'opacity' }}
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
        className={`relative z-10 flex max-h-full w-full max-w-lg flex-col bg-[#222738] pb-[env(safe-area-inset-bottom)] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_-14px_38px_rgba(0,0,0,0.58)] ${
          expanded ? 'rounded-t-none pt-[env(safe-area-inset-top)]' : 'rounded-t-3xl'
        } ${heightCls}`}
      >
        {/* Sticky swipe handle + header zone */}
        <div
          onPointerDown={onHandlePointerDown}
          onPointerMove={onHandlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          style={{ touchAction: 'none' }}
          className="shrink-0 cursor-grab select-none active:cursor-grabbing"
        >
          <div
            onClick={() => {
              if (!expandable || handleDragged.current) return;
              haptics.tap();
              setExpanded((v) => !v);
            }}
            className="flex justify-center pt-3 pb-2"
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

          {(title || headerRight || onBack) && (
            <div className="flex items-center justify-between gap-2 px-4 pt-0.5 pb-3">
              <div className="flex min-w-0 items-center gap-2">
                {onBack && (
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      onBack();
                    }}
                    aria-label="Back"
                    className="glass-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-200 active:scale-95 hover:text-white"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                )}
                <div className="min-w-0">
                  {title && (
                    <h2 className="truncate text-[0.95rem] font-semibold tracking-tight text-white">
                      {renderMiddotText(title)}
                    </h2>
                  )}
                  {subtitle && (
                    <p className="truncate text-[0.76rem] text-zinc-400">
                      {renderMiddotText(subtitle, 'text-zinc-600')}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {headerRight}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="glass-btn flex h-9 w-9 items-center justify-center rounded-xl text-zinc-200 active:scale-95 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        <div
          ref={scrollRef}
          onTouchStart={onBodyTouchStart}
          onTouchMove={onBodyTouchMove}
          onTouchEnd={finishDrag}
          onTouchCancel={finishDrag}
          style={{
            overscrollBehaviorY: 'contain',
            WebkitOverflowScrolling: 'touch',
            paddingBottom: footer
              ? 'calc(1rem + var(--sheet-kb-pad, 0px))'
              : expandable && !expanded
                ? `calc(${Math.round((1 - baseHeightRatio) * 100)}dvh + 1.5rem + env(safe-area-inset-bottom, 0px) + var(--sheet-kb-pad, 0px))`
                : 'calc(1.5rem + env(safe-area-inset-bottom, 0px) + var(--sheet-kb-pad, 0px))',
          }}
          className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-4 pt-1"
        >
          {children}
        </div>

        {footer && (
          <div
            ref={footerRef}
            style={{
              transform: !open
                ? 'translate3d(0, 0, 0)'
                : expandable && !expanded
                  ? `translate3d(0, calc(-1 * (${Math.round((1 - baseHeightRatio) * 100)}dvh + var(--keyboard-inset, 0px))), 0)`
                  : 'translate3d(0, calc(-1 * var(--keyboard-inset, 0px)), 0)',
              transition: open ? 'transform 160ms cubic-bezier(0.2, 0, 0, 1)' : 'none',
              willChange: 'transform',
              backfaceVisibility: 'hidden',
            }}
            className="relative z-20 shrink-0 border-t border-white/[0.08] bg-[#222738] px-4 pt-2.5 pb-3 shadow-[0_-8px_22px_rgba(0,0,0,0.34)]"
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
