import { useEffect, type ReactNode } from 'react';
import { AnimatePresence, motion, useDragControls, type PanInfo } from 'framer-motion';
import { X } from 'lucide-react';
import { haptics } from '@/core/haptics';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  headerRight?: ReactNode;
  children: ReactNode;
  tall?: boolean;
  size?: 'auto' | 'medium' | 'tall';
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  headerRight,
  children,
  tall = false,
  size,
}: BottomSheetProps) {
  const dragControls = useDragControls();
  const resolvedSize = size ?? (tall ? 'tall' : 'auto');
  const heightCls =
    resolvedSize === 'tall'
      ? 'h-[90dvh]'
      : resolvedSize === 'medium'
        ? 'h-[78dvh]'
        : 'max-h-[86dvh]';

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > 72 || info.velocity.y > 380) {
      haptics.tap();
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
            onClick={onClose}
            className="fixed inset-0 bg-black/72"
          />

          <motion.div
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.7 }}
            onDragEnd={handleDragEnd}
            initial={{ y: 96, opacity: 0, scale: 0.985 }}
            animate={{
              y: 0,
              opacity: 1,
              scale: 1,
              transition: { duration: 0.22, ease: [0.32, 0.72, 0, 1] },
            }}
            exit={{
              y: 96,
              opacity: 0,
              scale: 0.985,
              transition: { duration: 0.16, ease: [0.32, 0.72, 0, 1] },
            }}
            style={{ willChange: 'transform, opacity' }}
            className={`relative z-10 flex w-full max-w-lg flex-col rounded-t-3xl bg-[#181C26] shadow-[0_-14px_42px_rgba(0,0,0,0.65)] sm:rounded-3xl ${heightCls}`}
          >
            {/* Swipe-down handle + header zone */}
            <div
              onPointerDown={(e) => {
                // Avoid hijacking clicks on interactive buttons inside header
                if ((e.target as HTMLElement).closest('button')) return;
                dragControls.start(e);
              }}
              style={{ touchAction: 'none' }}
              className="cursor-grab select-none active:cursor-grabbing"
            >
              <div className="flex justify-center pt-2.5 pb-1.5">
                <div className="h-1 w-10 rounded-full bg-white/20" />
              </div>

              {(title || headerRight) && (
                <div className="flex items-center justify-between px-4 pt-0.5 pb-2.5">
                  <div className="min-w-0">
                    {title && (
                      <h2 className="truncate text-[15px] font-semibold tracking-tight text-white">
                        {title}
                      </h2>
                    )}
                    {subtitle && (
                      <p className="truncate text-[11px] text-zinc-400">{subtitle}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {headerRight}
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Close"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.08] text-zinc-300 active:scale-95 hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="no-scrollbar flex-1 overflow-y-auto px-4 py-3.5">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
