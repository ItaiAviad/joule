import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, X } from 'lucide-react';
import { haptics } from '@/core/haptics';
import { useBackHandler } from '@/hooks/useBackHandler';
import { renderMiddotText } from './MiddotText';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  onBack?: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  headerRight?: ReactNode;
  children: ReactNode;
  tall?: boolean;
  size?: 'auto' | 'medium' | 'tall';
  expandable?: boolean;
}

const EXIT_MS = 115;

type SheetStackEntry = {
  id: number;
  onBackOrClose: () => void;
};

let nextSheetId = 1;
const sheetStack: SheetStackEntry[] = [];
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
  children,
  tall = false,
  size,
  expandable = false,
}: BottomSheetProps) {
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const dismissedByDrag = useRef(false);
  const handleDragged = useRef(false);
  const dragState = useRef<{
    startY: number;
    lastY: number;
    lastT: number;
    vy: number;
    active: boolean;
    fromHandle: boolean;
    startHeight: number;
    baseHeight: number;
  } | null>(null);
  const onBackOrCloseRef = useRef(onBack ?? onClose);
  onBackOrCloseRef.current = onBack ?? onClose;

  useBackHandler(open, () => onBackOrCloseRef.current());

  useEffect(() => {
    if (open) {
      dismissedByDrag.current = false;
      setExpanded(false);
      setRendered(true);
      setClosing(false);
      return;
    }
    if (!rendered) return;
    setClosing(true);
    const t = window.setTimeout(() => {
      setRendered(false);
      setClosing(false);
      setExpanded(false);
      dismissedByDrag.current = false;
    }, EXIT_MS);
    return () => window.clearTimeout(t);
  }, [open, rendered]);

  // Register in shared sheet stack for Escape key & browser/Android hardware back gesture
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
      if (idx !== -1) {
        sheetStack.splice(idx, 1);
      }
    };
  }, [open]);

  // Render synchronously on open (zero extra frame delay)
  if (open && !rendered) {
    setRendered(true);
    setClosing(false);
    setExpanded(false);
  }

  if (!open && !rendered) return null;

  const resolvedSize = size ?? (tall ? 'tall' : 'auto');
  const baseHeightRatio = resolvedSize === 'tall' ? 0.85 : resolvedSize === 'medium' ? 0.76 : 0.84;
  const heightCls = expanded
    ? 'h-[100dvh]'
    : resolvedSize === 'tall'
      ? 'h-[85dvh]'
      : resolvedSize === 'medium'
        ? 'h-[76dvh]'
        : 'min-h-[62dvh] max-h-[84dvh]';

  const applyDragTransform = (dy: number) => {
    const sheet = sheetRef.current;
    if (sheet) {
      sheet.style.animation = 'none';
      sheet.style.transition = 'none';
      sheet.style.transform = `translate3d(0, ${dy}px, 0)`;
    }
    const backdrop = backdropRef.current;
    if (backdrop) {
      backdrop.style.animation = 'none';
      backdrop.style.transition = 'none';
      const ratio = Math.max(0, 1 - dy / 320);
      backdrop.style.opacity = String(ratio);
    }
  };

  const finishDrag = () => {
    const s = dragState.current;
    dragState.current = null;
    if (!s || !s.active) return;

    const rawDy = s.lastY - s.startY;
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;

    if (expandable && s.fromHandle && !expanded && rawDy < 0) {
      if (sheet) {
        sheet.style.transition =
          'height 220ms cubic-bezier(0.22, 1, 0.36, 1), border-radius 220ms ease-out, transform 180ms cubic-bezier(0.22, 1, 0.36, 1)';
        sheet.style.height = '';
        sheet.style.transform = 'translate3d(0, 0, 0)';
      }
      if (rawDy < -48 || s.vy < -0.35) {
        haptics.tap();
        setExpanded(true);
      }
      return;
    }

    if (expandable && expanded && rawDy > 0) {
      const shrinkSpan = Math.max(0, s.startHeight - s.baseHeight);
      const overflowDy = Math.max(0, rawDy - shrinkSpan);
      if (overflowDy > 72 || s.vy > 1.1) {
        dismissedByDrag.current = true;
        haptics.tap();
        if (sheet) {
          sheet.style.transition = `transform ${EXIT_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`;
          sheet.style.transform = 'translate3d(0, 100%, 0)';
        }
        if (backdrop) {
          backdrop.style.transition = `opacity ${EXIT_MS}ms ease-out`;
          backdrop.style.opacity = '0';
        }
        onClose();
      } else if (rawDy > 48 || s.vy > 0.35) {
        haptics.tap();
        if (sheet) {
          sheet.style.transition =
            'height 220ms cubic-bezier(0.22, 1, 0.36, 1), border-radius 220ms ease-out, transform 180ms cubic-bezier(0.22, 1, 0.36, 1)';
          sheet.style.height = '';
          sheet.style.transform = 'translate3d(0, 0, 0)';
        }
        if (backdrop) {
          backdrop.style.transition = 'opacity 180ms ease-out';
          backdrop.style.opacity = '1';
        }
        setExpanded(false);
      } else {
        if (sheet) {
          sheet.style.transition =
            'height 180ms cubic-bezier(0.22, 1, 0.36, 1), transform 180ms cubic-bezier(0.22, 1, 0.36, 1)';
          sheet.style.height = '';
          sheet.style.transform = 'translate3d(0, 0, 0)';
        }
        if (backdrop) {
          backdrop.style.transition = 'opacity 180ms ease-out';
          backdrop.style.opacity = '1';
        }
      }
      return;
    }

    const dy = Math.max(0, rawDy);
    if (dy > 64 || s.vy > 0.4) {
      dismissedByDrag.current = true;
      haptics.tap();
      if (sheet) {
        sheet.style.transition = `transform ${EXIT_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`;
        sheet.style.transform = 'translate3d(0, 100%, 0)';
      }
      if (backdrop) {
        backdrop.style.transition = `opacity ${EXIT_MS}ms ease-out`;
        backdrop.style.opacity = '0';
      }
      onClose();
    } else {
      if (sheet) {
        sheet.style.transition = 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)';
        sheet.style.height = '';
        sheet.style.transform = 'translate3d(0, 0, 0)';
      }
      if (backdrop) {
        backdrop.style.transition = 'opacity 180ms ease-out';
        backdrop.style.opacity = '1';
      }
    }
  };

  const onHandlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    handleDragged.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
    const now = performance.now();
    const startHeight = sheetRef.current?.getBoundingClientRect().height ?? 0;
    const baseHeight = Math.round(window.innerHeight * baseHeightRatio);
    dragState.current = {
      startY: e.clientY,
      lastY: e.clientY,
      lastT: now,
      vy: 0,
      active: true,
      fromHandle: true,
      startHeight,
      baseHeight,
    };
  };

  const onHandlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = dragState.current;
    if (!s) return;
    const now = performance.now();
    const dt = Math.max(1, now - s.lastT);
    s.vy = (e.clientY - s.lastY) / dt;
    s.lastY = e.clientY;
    s.lastT = now;
    const rawDy = e.clientY - s.startY;
    if (Math.abs(rawDy) > 6) handleDragged.current = true;
    const sheet = sheetRef.current;

    if (expandable) {
      if (!expanded && rawDy < 0) {
        const nextH = Math.min(window.innerHeight, s.startHeight - rawDy);
        if (sheet) {
          sheet.style.animation = 'none';
          sheet.style.transition = 'none';
          sheet.style.height = `${nextH}px`;
          sheet.style.transform = 'translate3d(0, 0, 0)';
        }
        return;
      }
      if (expanded && rawDy > 0) {
        const shrinkSpan = Math.max(0, s.startHeight - s.baseHeight);
        if (rawDy <= shrinkSpan) {
          if (sheet) {
            sheet.style.animation = 'none';
            sheet.style.transition = 'none';
            sheet.style.height = `${s.startHeight - rawDy}px`;
            sheet.style.transform = 'translate3d(0, 0, 0)';
          }
        } else {
          if (sheet) sheet.style.height = `${s.baseHeight}px`;
          applyDragTransform(rawDy - shrinkSpan);
        }
        return;
      }
      if (expanded && rawDy <= 0) return;
    }

    if (sheet && sheet.style.height) sheet.style.height = '';
    applyDragTransform(Math.max(0, rawDy));
  };

  // Allow natural pull-down-to-dismiss from the scroll body when already at scrollTop === 0
  const onBodyTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const el = scrollRef.current;
    if (!el || el.scrollTop > 0) return;
    const touch = e.touches[0];
    if (!touch) return;
    const now = performance.now();
    const startHeight = sheetRef.current?.getBoundingClientRect().height ?? 0;
    const baseHeight = Math.round(window.innerHeight * baseHeightRatio);
    dragState.current = {
      startY: touch.clientY,
      lastY: touch.clientY,
      lastT: now,
      vy: 0,
      active: false,
      fromHandle: false,
      startHeight,
      baseHeight,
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
    s.vy = (touch.clientY - s.lastY) / dt;
    s.lastY = touch.clientY;
    s.lastT = now;
    applyDragTransform(Math.max(0, touch.clientY - s.startY));
  };

  const content = (
    <div
      style={{ margin: 0 }}
      className={`fixed inset-0 z-50 m-0! flex items-end justify-center ${expanded ? 'pt-0' : 'pt-6'}`}
    >
      <div
        ref={backdropRef}
        onPointerDown={(e) => {
          e.preventDefault();
          onClose();
        }}
        style={{
          animation: dismissedByDrag.current
            ? undefined
            : closing
              ? `backdropOut ${EXIT_MS}ms ease-in forwards`
              : 'backdropIn 110ms ease-out both',
        }}
        className="fixed inset-0 bg-black/72"
      />

      <div
        ref={sheetRef}
        style={{
          willChange: 'transform, opacity',
          animation: dismissedByDrag.current
            ? undefined
            : closing
              ? `sheetOut ${EXIT_MS}ms ease-in forwards`
              : 'sheetIn 140ms cubic-bezier(0.16, 1, 0.3, 1) both',
        }}
        className={`relative z-10 flex w-full max-w-lg flex-col bg-[#23283A]/92 pb-[env(safe-area-inset-bottom)] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_-14px_40px_rgba(0,0,0,0.58)] backdrop-blur-2xl backdrop-saturate-150 ${expanded ? 'rounded-t-none pt-[env(safe-area-inset-top)]' : 'rounded-t-3xl'} ${heightCls}`}
      >
        {/* Sticky swipe handle + header zone (always anchored above scroll body) */}
        <div
          onPointerDown={onHandlePointerDown}
          onPointerMove={onHandlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          style={{ touchAction: 'none' }}
          className={`shrink-0 cursor-grab select-none active:cursor-grabbing ${
            expanded ? 'border-b border-white/[0.08] bg-[#24293A]' : ''
          }`}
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
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.08] text-zinc-300 active:scale-95 hover:bg-white/[0.14] hover:text-white"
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
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.08] text-zinc-300 active:scale-95 hover:bg-white/[0.14] hover:text-white"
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
          className="no-scrollbar flex-1 overflow-y-auto px-4 pt-1 pb-4"
        >
          {children}
        </div>
      </div>
    </div>
  );

  const portalTarget =
    typeof document !== 'undefined'
      ? (document.getElementById('joule-portal-root') ?? document.body)
      : null;

  return portalTarget ? createPortal(content, portalTarget) : content;
}
