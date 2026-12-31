import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

/**
 * A list whose rows open when added and close when removed, so the rows below glide instead of jump.
 * Children are `AnimatedRow`s with stable keys. Rows present at first render do not animate:
 * give the list a new `key` when it shows different data, such as another day.
 */
export function AnimatedRows({ children }: { children: ReactNode }) {
  return <AnimatePresence initial={false}>{children}</AnimatePresence>;
}

const CLOSED = { height: 0, opacity: 0, overflow: 'hidden' };

/** Put the gap between rows in `className` as bottom padding, so it opens and closes with the row. */
export function AnimatedRow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      initial={CLOSED}
      animate={{ height: 'auto', opacity: 1, transitionEnd: { overflow: 'visible' } }}
      exit={CLOSED}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className={className}>{children}</div>
    </motion.div>
  );
}
