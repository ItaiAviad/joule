import { useEffect, useRef, useState, type ReactNode } from 'react';

interface IncrementalListProps<T> {
  items: T[];
  renderItem: (item: T) => ReactNode;
  /** Rows mounted at first and added each time the end comes near */
  step?: number;
}

/** Long list that mounts rows as the user scrolls, so its sheet opens instantly. */
export function IncrementalList<T>({ items, renderItem, step = 20 }: IncrementalListProps<T>) {
  const [count, setCount] = useState(step);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const hasMore = count < items.length;

  useEffect(() => {
    const el = sentinelRef.current;
    if (!hasMore || !el) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) setCount((c) => c + step);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, count, step]);

  return (
    <div className="relative space-y-1.5">
      {items.slice(0, count).map(renderItem)}
      {/* Reaches up from the end so the next rows mount before it is visible */}
      {hasMore && (
        <div ref={sentinelRef} aria-hidden className="pointer-events-none absolute bottom-0 h-[600px] w-px" />
      )}
    </div>
  );
}
