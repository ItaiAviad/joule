import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { closeKeyboard } from '@/native';
import { keyboardRoomUsed, restingRect } from '@/hooks/glide';
import { useBackHandler } from '@/hooks/useBackHandler';

interface PopoverProps {
  /** The control that opens it */
  anchor: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** Edge that lines up with the control */
  align?: 'left' | 'right';
  className?: string;
  children: ReactNode;
}

const GAP = 6;
const MARGIN = 10;

const portalRoot = () => document.getElementById('joule-portal-root');

/** The visible app area; on a desktop that is the phone frame, which also holds `fixed` elements */
function visibleArea() {
  const root = portalRoot();
  if (!root) return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  const rect = root.getBoundingClientRect();
  return {
    left: rect.left + root.clientLeft,
    top: rect.top + root.clientTop,
    width: root.clientWidth,
    height: root.clientHeight,
  };
}

/** Where the control rests when the keyboard is closed */
function finalRect(el: HTMLElement) {
  const rect = restingRect(el);
  const body = el.closest<HTMLElement>('[data-sheet-body]');
  const shift = body ? keyboardRoomUsed(body) : 0;
  return { ...rect, top: rect.top + shift, bottom: rect.bottom + shift };
}

/**
 * Floating panel for dropdowns and pickers. It lives above the sheets, so a sheet's header, footer
 * or scroll area never covers it, and it always stays fully on screen. It opens at once, at the place
 * where its control rests without the keyboard, and then closes the keyboard. Mount it while it is open.
 */
export function Popover({ anchor, onClose, align = 'left', className = '', children }: PopoverProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useBackHandler(true, onClose);

  const placedAt = useRef(0);
  useLayoutEffect(() => {
    // After the first frame, so the work of the closing keyboard never delays the popover
    requestAnimationFrame(() => window.setTimeout(closeKeyboard));
    const place = () => {
      const el = ref.current;
      const from = anchor.current && finalRect(anchor.current);
      if (!el || !from) return;
      placedAt.current = from.top;
      const area = visibleArea();
      el.style.minWidth = `${from.width}px`;
      el.style.maxWidth = `${area.width - 2 * MARGIN}px`;
      el.style.maxHeight = `${area.height - 2 * MARGIN}px`;
      const { offsetWidth: width, offsetHeight: height } = el;
      const below = from.bottom - area.top + GAP;
      const above = from.top - area.top - GAP - height;
      const fitsBelow = below + height <= area.height - MARGIN;
      const top = fitsBelow ? below : above >= MARGIN ? above : area.height - MARGIN - height;
      const left = (align === 'right' ? from.right - width : from.left) - area.left;
      el.style.top = `${Math.max(MARGIN, top)}px`;
      el.style.left = `${Math.max(MARGIN, Math.min(area.width - MARGIN - width, left))}px`;
      el.style.transformOrigin = fitsBelow ? 'top' : 'bottom';
    };
    place();
    const size = new ResizeObserver(place);
    if (ref.current) size.observe(ref.current);
    window.addEventListener('resize', place);
    return () => {
      size.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [anchor, align]);

  useEffect(() => {
    const outside = (e: Event) => {
      const at = e.target as Node;
      if (!ref.current?.contains(at) && !anchor.current?.contains(at)) closeRef.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Only the popover closes, not the sheet under it
      e.stopImmediatePropagation();
      closeRef.current();
    };
    // The page moved away from under the popover
    const onScroll = (e: Event) => {
      const at = anchor.current;
      if (at && (e.target as Node).contains(at) && Math.abs(finalRect(at).top - placedAt.current) > 4) {
        closeRef.current();
      }
    };
    window.addEventListener('pointerdown', outside, true);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [anchor]);

  return createPortal(
    <div
      ref={ref}
      className={`glass-floating glass-solid animate-popover-in no-scrollbar fixed z-[1000] w-max overflow-y-auto overscroll-contain rounded-2xl ${className}`}
    >
      {children}
    </div>,
    portalRoot() ?? document.body
  );
}
