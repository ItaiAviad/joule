import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Copy, Trash2 } from 'lucide-react';
import { haptics } from '@/core/haptics';

export type SwipeTone = 'emerald' | 'rose';
type Side = 'start' | 'end';

export interface SwipeAction {
  icon: ReactNode;
  label: string;
  tone: SwipeTone;
  onAction: () => void;
}

interface SwipeRowProps {
  children: ReactNode;
  /** Action on the leading edge, uncovered by swiping right */
  start?: SwipeAction;
  /**
   * `reveal` (default): a swipe only uncovers the action button, which must then
   * be tapped. Nothing ever fires from the swipe itself, so a stray horizontal
   * gesture (e.g. while changing pages) cannot copy or delete anything.
   * `commit`: releasing past the threshold runs the action immediately; meant
   * for fast, non-destructive actions such as quick-logging a food. Only the
   * leading action commits: the trailing Delete always needs its tap.
   */
  mode?: 'reveal' | 'commit';
  disabled?: boolean;
  /** Trailing Delete action: the row slides away, then this runs */
  onDelete?: () => void;
  /** Leading Copy action */
  onCopy?: () => void;
}

const OPEN_WIDTH = 72;
const COMMIT_THRESHOLD = 84;
/** Finger travel before a touch counts as a swipe */
const SLOP = 8;
const SETTLE_MS = 220;
const LEAVE_MS = 190;
const LEAVE_EASE = 'cubic-bezier(0.4, 0, 0.3, 1)';
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

const TONE: Record<SwipeTone, string> = {
  emerald: 'bg-emerald-500/25 text-emerald-300',
  rose: 'bg-rose-500/25 text-rose-300',
};

/**
 * Swipe row with one optional action per side. The finger moves the row directly and every
 * release is a CSS transform transition, which the GPU finishes smoothly even while the app
 * is busy. Actions run after the row settles, so their work never lands inside the motion.
 */
export function SwipeRow({ children, start, mode = 'reveal', disabled = false, onDelete, onCopy }: SwipeRowProps) {
  const leading: SwipeAction | undefined =
    start ?? (onCopy && { icon: <Copy className="h-4 w-4" />, label: 'Copy', tone: 'emerald', onAction: onCopy });
  const trailing: SwipeAction | undefined =
    onDelete && { icon: <Trash2 className="h-4 w-4" />, label: 'Delete', tone: 'rose', onAction: onDelete };
  const interactive = !disabled && Boolean(leading || trailing);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const actionRefs = useRef<Record<Side, HTMLDivElement | null>>({ start: null, end: null });
  const drag = useRef<{ id: number; x: number; y: number; from: number; locked: boolean; past: boolean } | null>(null);
  const offset = useRef(0);
  const swallowClick = useRef(false);
  /** One press gives both a pointer release and a click: act once */
  const ran = useRef(false);
  const press = useRef<{ id: number; side: Side; x: number; y: number } | null>(null);
  const [openSide, setOpenSide] = useState<Side | null>(null);

  const moveTo = (x: number, animated: boolean) => {
    offset.current = x;
    const content = contentRef.current;
    if (!content) return;
    content.style.transition = animated ? `transform ${SETTLE_MS}ms ${EASE}` : 'none';
    content.style.transform = x === 0 ? '' : `translate3d(${x}px, 0, 0)`;
    for (const side of ['start', 'end'] as const) {
      const el = actionRefs.current[side];
      if (!el) continue;
      const shown = side === 'start' ? x : -x;
      el.style.transition = animated ? `opacity ${SETTLE_MS}ms linear` : 'none';
      el.style.opacity = String(Math.min(1, Math.max(0, (shown - 6) / 44)));
    }
  };

  const settle = (side: Side | null) => {
    setOpenSide(side);
    moveTo(side === 'start' ? OPEN_WIDTH : side === 'end' ? -OPEN_WIDTH : 0, true);
  };

  // An open row closes as soon as the user touches anywhere else
  useEffect(() => {
    if (!openSide) return;
    const onDown = (e: globalThis.PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) settle(null);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSide]);

  useEffect(() => {
    if (!disabled) return;
    drag.current = null;
    if (offset.current !== 0) settle(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled]);

  const onPointerDown = (e: PointerEvent) => {
    swallowClick.current = false;
    if (!interactive || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: offset.current, locked: false, past: false };
  };

  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x;
    if (!d.locked) {
      const dy = Math.abs(e.clientY - d.y);
      if (Math.abs(dx) < SLOP && dy < SLOP) return;
      if (Math.abs(dx) < dy * 1.2) {
        drag.current = null;
        return;
      }
      // Nothing on that side: the swipe is for the panes under the row
      if (d.from === 0 && (dx > 0 ? !leading : !trailing)) {
        drag.current = null;
        swallowClick.current = true;
        return;
      }
      d.locked = true;
      if (rootRef.current) rootRef.current.dataset.dragged = '';
      // Start from here, or the row would jump by the travel that decided the direction
      d.x = e.clientX;
      swallowClick.current = true;
      contentRef.current?.setPointerCapture(e.pointerId);
      return;
    }
    let x = d.from + dx;
    // Closing an open Delete must not go on into a commit
    if ((x > 0 && (!leading || (mode === 'commit' && d.from < 0))) || (x < 0 && !trailing)) x = 0;
    const commits = mode === 'commit' && x > 0;
    const limit = commits ? COMMIT_THRESHOLD : OPEN_WIDTH;
    // Past its stop the row follows more slowly, so the stop can be felt
    if (Math.abs(x) > limit) x = Math.sign(x) * (limit + (Math.abs(x) - limit) * 0.3);
    const past = commits && x >= limit;
    if (past && !d.past) haptics.tick();
    d.past = past;
    moveTo(x, false);
  };

  const onPointerEnd = (e: PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    delete rootRef.current?.dataset.dragged;
    if (!d?.locked || e.pointerId !== d.id) return;
    const x = offset.current;
    if (mode === 'commit' && x > 0) {
      moveTo(0, true);
      if (d.past && leading && e.type !== 'pointercancel') {
        haptics.success();
        window.setTimeout(leading.onAction, SETTLE_MS);
      }
      return;
    }
    settle(x > OPEN_WIDTH * 0.35 ? 'start' : x < -OPEN_WIDTH * 0.35 ? 'end' : null);
  };

  const run = (side: Side, action: SwipeAction) => {
    if (ran.current) return;
    ran.current = true;
    window.setTimeout(() => (ran.current = false), 500);
    if (side === 'end') {
      haptics.delete();
      // The row leaves while the list closes the gap: one motion. These animations also go on in the
      // copy of the row that `AnimatedRows` keeps, which a CSS transition does not.
      const content = contentRef.current;
      const from = offset.current;
      offset.current = -(rootRef.current?.offsetWidth ?? 400);
      content?.animate(
        [{ transform: `translate3d(${from}px, 0, 0)` }, { transform: `translate3d(${offset.current}px, 0, 0)` }],
        { duration: LEAVE_MS, easing: LEAVE_EASE, fill: 'forwards' }
      );
      actionRefs.current.end?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: LEAVE_MS, fill: 'forwards' });
      // Two frames: the row already moves when the app starts its own work
      requestAnimationFrame(() => requestAnimationFrame(action.onAction));
    } else {
      haptics.success();
      settle(null);
      window.setTimeout(action.onAction, SETTLE_MS - 60);
    }
  };

  // An open action answers to the finger itself, not to `click`: the browser drops the click when
  // the finger slides a little, and gives it to the row while the row is still moving
  const onPressStart = (e: PointerEvent) => {
    press.current = null;
    const rect = rootRef.current?.getBoundingClientRect();
    if (!openSide || !rect) return;
    const depth = openSide === 'end' ? rect.right - e.clientX : e.clientX - rect.left;
    if (depth <= OPEN_WIDTH + 6) press.current = { id: e.pointerId, side: openSide, x: e.clientX, y: e.clientY };
  };
  const onPressEnd = (e: PointerEvent) => {
    const p = press.current;
    press.current = null;
    if (!p || p.id !== e.pointerId || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 28) return;
    const action = p.side === 'end' ? trailing : leading;
    if (!action) return;
    drag.current = null;
    swallowClick.current = true;
    run(p.side, action);
  };

  const renderAction = (action: SwipeAction, side: Side) => {
    const isOpen = openSide === side;
    const body = (
      <span style={{ width: OPEN_WIDTH }} className="flex flex-col items-center justify-center gap-0.5">
        {action.icon}
        <span className="text-[0.62rem] leading-none font-semibold">{action.label}</span>
      </span>
    );
    return (
      <div
        ref={(el) => {
          actionRefs.current[side] = el;
        }}
        className={`absolute inset-0 flex items-stretch rounded-2xl opacity-0 ${TONE[action.tone]} ${
          side === 'start' ? 'justify-start' : 'justify-end'
        } ${isOpen ? '' : 'pointer-events-none'}`}
      >
        {mode === 'reveal' || side === 'end' ? (
          <button
            type="button"
            tabIndex={isOpen ? 0 : -1}
            aria-hidden={!isOpen}
            aria-label={action.label}
            onClick={() => run(side, action)}
            style={{ touchAction: 'none' }}
            className="flex items-center justify-center active:brightness-125"
          >
            {body}
          </button>
        ) : (
          <span aria-hidden="true" className="flex items-center justify-center">
            {body}
          </span>
        )}
      </div>
    );
  };

  return (
    <div
      ref={rootRef}
      onPointerDownCapture={onPressStart}
      onPointerUpCapture={onPressEnd}
      // Only rows that actually respond to horizontal drags opt out of page swiping
      data-no-tab-swipe={interactive ? 'true' : undefined}
      className="relative overflow-hidden rounded-2xl"
    >
      {interactive && leading && renderAction(leading, 'start')}
      {interactive && trailing && renderAction(trailing, 'end')}

      <div
        ref={contentRef}
        style={{ touchAction: interactive ? 'pan-y' : undefined }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={(e) => {
          // The click that ends a swipe, or a tap on an uncovered row, must not open the row
          const endsSwipe = swallowClick.current;
          if (!endsSwipe && !openSide) return;
          swallowClick.current = false;
          e.stopPropagation();
          e.preventDefault();
          // A mouse sends this click right after the swipe that opened the row: keep it open
          if (!endsSwipe && openSide && offset.current !== 0 && !drag.current) settle(null);
        }}
        className="relative z-10"
      >
        {children}
      </div>
    </div>
  );
}
