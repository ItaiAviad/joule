import { useEffect, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  headerRight?: ReactNode;
  children: ReactNode;
  tall?: boolean;
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  headerRight,
  children,
  tall = false,
}: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12, ease: 'easeOut' }}
            onClick={onClose}
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
          />

          <motion.div
            initial={{ y: 36, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            style={{ willChange: 'transform, opacity' }}
            className={`relative z-10 flex w-full max-w-lg flex-col rounded-t-2xl border border-white/10 bg-[#13151B] shadow-2xl sm:rounded-2xl ${
              tall ? 'h-[90dvh]' : 'max-h-[86dvh]'
            }`}
          >
            <div className="flex justify-center pt-2 pb-1">
              <div className="h-1 w-9 rounded-full bg-white/15" />
            </div>

            {(title || headerRight) && (
              <div className="flex items-center justify-between border-b border-white/[0.06] px-4 pt-1 pb-2.5">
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
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.07] text-zinc-400 transition duration-100 active:scale-95 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-4 py-3.5">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
