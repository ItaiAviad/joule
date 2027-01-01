import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { haptics } from '@/core/haptics';
import { glideFrom } from '@/hooks/glide';

interface CollapsibleProps {
  title: string;
  /** Small number beside the title, such as how many values it holds */
  count?: number;
  open: boolean;
  onToggle: () => void;
  /** Small button beside the arrow */
  action?: ReactNode;
  children: ReactNode;
}

/**
 * Card that opens under its title. The new height applies at once; the content fades in and
 * everything below glides to its new place, so no frame needs layout.
 */
export function Collapsible({ title, count, open, onToggle, action, children }: CollapsibleProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const last = useRef({ open, height: 0 });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const height = el.offsetHeight;
    const prev = last.current;
    last.current = { open, height };
    if (prev.open === open || prev.height === 0 || height === 0) return;
    for (let next = el.nextElementSibling; next; next = next.nextElementSibling) {
      glideFrom(next, `translate3d(0, ${prev.height - height}px, 0)`);
    }
  });

  return (
    <div ref={ref} className="surface-card relative overflow-hidden rounded-2xl">
      {action && <div className="absolute top-0 right-10 flex h-12 items-center">{action}</div>}
      <button
        type="button"
        onClick={() => {
          haptics.tap();
          onToggle();
        }}
        aria-expanded={open}
        className="flex h-12 w-full items-center gap-2 px-4 text-left active:bg-white/[0.03]"
      >
        <span className="text-xs font-semibold text-zinc-200">{title}</span>
        {count !== undefined && (
          <span
            className={`tabular rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[0.7rem] ${
              count > 0 ? 'text-zinc-400' : 'text-zinc-600'
            }`}
          >
            {count}
          </span>
        )}
        <ChevronDown
          className={`ml-auto h-4 w-4 text-zinc-500 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && <div className="animate-reveal border-t border-white/[0.06]">{children}</div>}
    </div>
  );
}
