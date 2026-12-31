import { useEffect, useRef, useState, type ReactNode } from 'react';
import { animate, motion, useMotionValue, useTransform, type PanInfo } from 'framer-motion';
import { Copy, Trash2 } from 'lucide-react';
import { haptics } from '@/core/haptics';

export type SwipeTone = 'emerald' | 'rose' | 'violet' | 'sky';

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
  /** Action on the trailing edge, uncovered by swiping left */
  end?: SwipeAction;
  /**
   * `reveal` (default): a swipe only uncovers the action button, which must then
   * be tapped. Nothing ever fires from the swipe itself, so a stray horizontal
   * gesture (e.g. while changing pages) cannot copy or delete anything.
   * `commit`: releasing past the threshold runs the action immediately; meant
   * for fast, non-destructive actions such as quick-logging a food.
   */
  mode?: 'reveal' | 'commit';
  disabled?: boolean;
  /** Shorthand for a trailing Delete action */
  onDelete?: () => void;
  /** Shorthand for a leading Copy action */
  onCopy?: () => void;
}

const OPEN_WIDTH = 72;
const COMMIT_THRESHOLD = 84;
const SPRING = { type: 'spring' as const, stiffness: 520, damping: 40, mass: 0.5 };

const TONE: Record<SwipeTone, { wash: string; solid: string; text: string }> = {
  emerald: { wash: 'bg-emerald-500/20', solid: 'bg-emerald-500/30', text: 'text-emerald-300' },
  rose: { wash: 'bg-rose-500/20', solid: 'bg-rose-500/30', text: 'text-rose-300' },
  violet: { wash: 'bg-accent/22', solid: 'bg-accent/36', text: 'text-accent-light' },
  sky: { wash: 'bg-sky-500/20', solid: 'bg-sky-500/30', text: 'text-sky-300' },
};

/**
 * Smooth 60fps swipe row with one optional action per side.
 * Direction-locked so vertical scroll and long-press drag never collide.
 */
export function SwipeRow({
  children,
  start,
  end,
  mode = 'reveal',
  disabled = false,
  onDelete,
  onCopy,
}: SwipeRowProps) {
  const leading: SwipeAction | undefined =
    start ??
    (onCopy
      ? { icon: <Copy className="h-4 w-4" />, label: 'Copy', tone: 'emerald', onAction: onCopy }
      : undefined);
  const trailing: SwipeAction | undefined =
    end ??
    (onDelete
      ? { icon: <Trash2 className="h-4 w-4" />, label: 'Delete', tone: 'rose', onAction: onDelete }
      : undefined);

  const x = useMotionValue(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const crossedRef = useRef<'none' | 'start' | 'end'>('none');
  const [openSide, setOpenSide] = useState<'none' | 'start' | 'end'>('none');

  const limit = mode === 'commit' ? COMMIT_THRESHOLD : OPEN_WIDTH;
  const startOpacity = useTransform(x, [8, limit * 0.7], [0, 1]);
  const endOpacity = useTransform(x, [-8, -limit * 0.7], [0, 1]);
  const startScale = useTransform(x, [16, limit], [0.85, 1.06]);
  const endScale = useTransform(x, [-16, -limit], [0.85, 1.06]);

  const close = () => {
    setOpenSide('none');
    animate(x, 0, SPRING);
  };

  // An open row closes as soon as the user touches anywhere else
  useEffect(() => {
    if (openSide === 'none') return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close();
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSide]);

  useEffect(() => {
    if (disabled && openSide !== 'none') close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled]);

  const handleDragStart = () => {
    draggingRef.current = true;
    crossedRef.current = 'none';
  };

  const handleDrag = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (mode !== 'commit') return;
    const side: 'none' | 'start' | 'end' =
      info.offset.x > COMMIT_THRESHOLD && leading
        ? 'start'
        : info.offset.x < -COMMIT_THRESHOLD && trailing
          ? 'end'
          : 'none';
    if (side !== crossedRef.current) {
      crossedRef.current = side;
      if (side !== 'none') haptics.tap();
    }
  };

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (mode === 'commit') {
      animate(x, 0, SPRING);
      if (info.offset.x > COMMIT_THRESHOLD && leading) {
        haptics.success();
        leading.onAction();
      } else if (info.offset.x < -COMMIT_THRESHOLD && trailing) {
        haptics.tap();
        trailing.onAction();
      }
    } else {
      const pos = x.get();
      if (pos > OPEN_WIDTH * 0.55 && leading) {
        if (openSide !== 'start') haptics.tap();
        setOpenSide('start');
        animate(x, OPEN_WIDTH, SPRING);
      } else if (pos < -OPEN_WIDTH * 0.55 && trailing) {
        if (openSide !== 'end') haptics.tap();
        setOpenSide('end');
        animate(x, -OPEN_WIDTH, SPRING);
      } else {
        close();
      }
    }
    crossedRef.current = 'none';
    // Prevent the trailing click right after a horizontal drag
    setTimeout(() => {
      draggingRef.current = false;
    }, 60);
  };

  const runAction = (action: SwipeAction, destructive: boolean) => {
    if (destructive) haptics.delete();
    else haptics.success();
    close();
    action.onAction();
  };

  const renderAction = (action: SwipeAction, side: 'start' | 'end') => {
    const tone = TONE[action.tone];
    const isOpen = openSide === side;
    const align = side === 'start' ? 'justify-start' : 'justify-end';
    const inner = (
      <motion.span
        style={{ scale: side === 'start' ? startScale : endScale, width: OPEN_WIDTH }}
        className={`flex flex-col items-center justify-center gap-0.5 ${tone.text}`}
      >
        {action.icon}
        <span className="text-[0.62rem] leading-none font-semibold tracking-wide">
          {action.label}
        </span>
      </motion.span>
    );
    return (
      <motion.div
        style={{ opacity: side === 'start' ? startOpacity : endOpacity }}
        className={`absolute inset-0 flex items-stretch rounded-xl ${align} ${
          isOpen ? tone.solid : tone.wash
        } ${isOpen ? '' : 'pointer-events-none'}`}
      >
        {mode === 'reveal' ? (
          <button
            type="button"
            tabIndex={isOpen ? 0 : -1}
            aria-hidden={!isOpen}
            aria-label={action.label}
            onClick={() => runAction(action, action.tone === 'rose')}
            className="flex items-center justify-center active:brightness-125"
          >
            {inner}
          </button>
        ) : (
          <span aria-hidden="true" className="flex items-center justify-center">
            {inner}
          </span>
        )}
      </motion.div>
    );
  };

  const interactive = !disabled && Boolean(leading || trailing);

  return (
    <div
      ref={rootRef}
      // Only rows that actually respond to horizontal drags opt out of page swiping
      data-no-tab-swipe={interactive ? 'true' : undefined}
      className="relative overflow-hidden rounded-xl"
      onClickCapture={(e) => {
        if (draggingRef.current) {
          e.stopPropagation();
          e.preventDefault();
          return;
        }
        // Tapping the row itself while an action is uncovered just closes it
        if (openSide !== 'none' && !(e.target as HTMLElement).closest('[data-swipe-content]')) return;
        if (openSide !== 'none') {
          e.stopPropagation();
          e.preventDefault();
          close();
        }
      }}
    >
      {interactive && leading && renderAction(leading, 'start')}
      {interactive && trailing && renderAction(trailing, 'end')}

      <motion.div
        data-swipe-content
        style={{ x }}
        drag={interactive ? 'x' : false}
        dragDirectionLock
        dragConstraints={{
          left: trailing ? -(limit + 20) : 0,
          right: leading ? limit + 20 : 0,
        }}
        dragElastic={0.1}
        dragMomentum={false}
        onDragStart={handleDragStart}
        onDrag={handleDrag}
        onDragEnd={handleDragEnd}
        className="relative z-10 active:will-change-transform"
      >
        {children}
      </motion.div>
    </div>
  );
}
