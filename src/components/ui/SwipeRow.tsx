import { useState, type ReactNode } from 'react';
import { motion, type PanInfo } from 'framer-motion';
import { Copy, Trash2 } from 'lucide-react';
import { haptics } from '@/core/haptics';

interface SwipeRowProps {
  children: ReactNode;
  onDelete?: () => void;
  onCopy?: () => void;
}

/**
 * 60fps Android-native swipe row:
 * - Swipe left to reveal Delete
 * - Swipe right to quick Copy/Duplicate
 */
export function SwipeRow({ children, onDelete, onCopy }: SwipeRowProps) {
  const [swiped, setSwiped] = useState<'none' | 'left' | 'right'>('none');

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x < -72 && onDelete) {
      haptics.delete();
      setSwiped('none');
      onDelete();
    } else if (info.offset.x > 72 && onCopy) {
      haptics.tap();
      setSwiped('none');
      onCopy();
    } else {
      setSwiped('none');
    }
  };

  return (
    <div data-no-tab-swipe="true" className="relative overflow-hidden rounded-2xl">
      {/* Background action cues */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-between px-4 text-xs font-medium">
        <div className="flex items-center gap-1.5 text-emerald-400">
          {onCopy && (
            <>
              <Copy className="h-4 w-4" />
              <span>Copy</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-1.5 text-rose-400">
          {onDelete && (
            <>
              <span>Delete</span>
              <Trash2 className="h-4 w-4" />
            </>
          )}
        </div>
      </div>

      <motion.div
        drag="x"
        dragConstraints={{ left: onDelete ? -110 : 0, right: onCopy ? 110 : 0 }}
        dragElastic={0.18}
        animate={{ x: swiped === 'left' ? -80 : swiped === 'right' ? 80 : 0 }}
        transition={{ type: 'spring', stiffness: 650, damping: 44, mass: 0.5 }}
        onDragEnd={handleDragEnd}
        className="relative z-10 bg-[#111216]"
      >
        {children}
      </motion.div>
    </div>
  );
}
