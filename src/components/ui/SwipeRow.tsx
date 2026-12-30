import { useRef, type ReactNode } from 'react';
import { animate, motion, useMotionValue, useTransform, type PanInfo } from 'framer-motion';
import { Copy, Trash2 } from 'lucide-react';
import { haptics } from '@/core/haptics';

interface SwipeRowProps {
  children: ReactNode;
  onDelete?: () => void;
  onCopy?: () => void;
  disabled?: boolean;
}

const THRESHOLD = 76;

/**
 * Smooth 60fps swipe row:
 * - Swipe right to Copy/Duplicate
 * - Swipe left to Delete
 * - Direction-locked so vertical scroll and long-press move never collide
 */
export function SwipeRow({ children, onDelete, onCopy, disabled = false }: SwipeRowProps) {
  const x = useMotionValue(0);
  const crossedRef = useRef<'none' | 'left' | 'right'>('none');
  const draggingRef = useRef(false);

  const copyOpacity = useTransform(x, [12, 56], [0, 1]);
  const copyScale = useTransform(x, [20, THRESHOLD], [0.85, 1.08]);
  const deleteOpacity = useTransform(x, [-12, -56], [0, 1]);
  const deleteScale = useTransform(x, [-20, -THRESHOLD], [0.85, 1.08]);

  const handleDragStart = () => {
    draggingRef.current = true;
    crossedRef.current = 'none';
  };

  const handleDrag = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x > THRESHOLD && onCopy && crossedRef.current !== 'right') {
      crossedRef.current = 'right';
      haptics.tap();
    } else if (info.offset.x < -THRESHOLD && onDelete && crossedRef.current !== 'left') {
      crossedRef.current = 'left';
      haptics.tap();
    } else if (
      Math.abs(info.offset.x) <= THRESHOLD &&
      crossedRef.current !== 'none'
    ) {
      crossedRef.current = 'none';
    }
  };

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const offsetX = info.offset.x;
    animate(x, 0, { type: 'spring', stiffness: 520, damping: 40, mass: 0.5 });

    if (offsetX < -THRESHOLD && onDelete) {
      haptics.delete();
      onDelete();
    } else if (offsetX > THRESHOLD && onCopy) {
      haptics.success();
      onCopy();
    }

    crossedRef.current = 'none';
    // Prevent trailing click right after a horizontal drag
    setTimeout(() => {
      draggingRef.current = false;
    }, 60);
  };

  return (
    <div
      data-no-tab-swipe="true"
      className="relative overflow-hidden rounded-xl"
      onClickCapture={(e) => {
        if (draggingRef.current) {
          e.stopPropagation();
          e.preventDefault();
        }
      }}
    >
      {/* Copy cue (revealed on right swipe) */}
      {onCopy && (
        <motion.div
          style={{ opacity: copyOpacity }}
          className="pointer-events-none absolute inset-0 flex items-center justify-start rounded-xl bg-emerald-500/20 px-4 text-xs font-semibold text-emerald-300"
        >
          <motion.div style={{ scale: copyScale }} className="flex items-center gap-1.5">
            <Copy className="h-4 w-4" />
            <span>Copy</span>
          </motion.div>
        </motion.div>
      )}

      {/* Delete cue (revealed on left swipe) */}
      {onDelete && (
        <motion.div
          style={{ opacity: deleteOpacity }}
          className="pointer-events-none absolute inset-0 flex items-center justify-end rounded-xl bg-rose-500/20 px-4 text-xs font-semibold text-rose-300"
        >
          <motion.div style={{ scale: deleteScale }} className="flex items-center gap-1.5">
            <span>Delete</span>
            <Trash2 className="h-4 w-4" />
          </motion.div>
        </motion.div>
      )}

      <motion.div
        style={{ x }}
        drag={disabled ? false : 'x'}
        dragDirectionLock
        dragConstraints={{ left: onDelete ? -104 : 0, right: onCopy ? 104 : 0 }}
        dragElastic={0.12}
        dragMomentum={false}
        onDragStart={handleDragStart}
        onDrag={handleDrag}
        onDragEnd={handleDragEnd}
        className="relative z-10 will-change-transform"
      >
        {children}
      </motion.div>
    </div>
  );
}
