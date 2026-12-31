import { Utensils } from 'lucide-react';
import { haptics } from '@/core/haptics';
import { SwipeRow } from '@/components/ui/SwipeRow';

interface LibraryRowProps {
  name: string;
  meta?: string;
  /** Calories of one serving; missing when the food has no serving */
  serving?: { label: string; calories: number };
  per100g: number;
  onOpen: () => void;
  onLog: () => void;
  onDelete: () => void;
}

/** A recipe or custom food: calories only, the rest is one tap away. Every line stays on one line. */
export function LibraryRow({ name, meta, serving, per100g, onOpen, onLog, onDelete }: LibraryRowProps) {
  const stat = (label: string, calories: number) => (
    <span className="flex min-w-0 items-baseline gap-1.5 whitespace-nowrap">
      <span className="tabular text-sm font-semibold text-white">
        {calories}
        <span className="ml-0.5 text-[0.7rem] font-normal text-zinc-500">kcal</span>
      </span>
      <span dir="auto" className="truncate text-[0.72rem] text-zinc-500">
        {label}
      </span>
    </span>
  );

  return (
    <SwipeRow onDelete={onDelete}>
      <div className="surface-card relative rounded-2xl">
        <button
          type="button"
          onClick={() => {
            haptics.tap();
            onOpen();
          }}
          className="block w-full px-4 py-3 text-left"
        >
          <span dir="auto" className="block truncate pr-20 text-[0.9rem] font-semibold text-white">
            {name}
          </span>
          {meta && (
            <span dir="auto" className="tabular mt-1 block truncate pr-20 text-[0.72rem] text-zinc-400">
              {meta}
            </span>
          )}
          <span className="mt-2.5 grid grid-cols-2 gap-3 border-t border-white/[0.07] pt-2.5">
            {serving && stat(serving.label, serving.calories)}
            {stat('Per 100g', per100g)}
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            haptics.tap();
            onLog();
          }}
          className="glass-btn absolute top-3 right-3 flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-white active:scale-95"
        >
          <Utensils className="h-3.5 w-3.5" />
          Log
        </button>
      </div>
    </SwipeRow>
  );
}
