import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BookPlus, CheckCheck, Copy, Trash2 } from 'lucide-react';
import { haptics } from '@/core/haptics';

interface SelectionBarProps {
  count: number;
  calories: number;
  allSelected: boolean;
  onToggleAll: () => void;
  onRecipe: () => void;
  onCopy: () => void;
  onDelete: () => void;
}

/** Actions for the selected foods. Replaces the nav bar while foods are selected. */
export function SelectionBar({ count, calories, allSelected, onToggleAll, onRecipe, onCopy, onDelete }: SelectionBarProps) {
  // It takes the nav bar's place, so the bar must not show through
  useEffect(() => {
    document.documentElement.toggleAttribute('data-selecting', true);
    return () => void document.documentElement.toggleAttribute('data-selecting', false);
  }, []);

  const action = (label: string, icon: ReactNode, run: () => void, cls = 'text-zinc-200') => (
    <button
      type="button"
      onClick={() => {
        haptics.tap();
        run();
      }}
      className={`flex h-12 min-w-14 flex-col items-center justify-center gap-1 rounded-2xl px-1.5 text-[0.66rem] leading-none font-medium active:bg-white/[0.08] ${cls}`}
    >
      {icon}
      {label}
    </button>
  );

  return createPortal(
    <div className="animate-popover-in fixed right-0 bottom-0 left-0 z-[45] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="glass-floating glass-solid mx-auto flex max-w-2xl items-center rounded-[24px] px-2 py-1.5">
        <div className="tabular min-w-0 flex-1 pl-2.5">
          <div className="truncate text-sm font-semibold text-white">{count} {count === 1 ? 'food' : 'foods'}</div>
          <div className="truncate text-[0.72rem] text-zinc-400">{calories} kcal</div>
        </div>
        {action(allSelected ? 'None' : 'All', <CheckCheck className="h-4.5 w-4.5" />, onToggleAll)}
        {action('Recipe', <BookPlus className="h-4.5 w-4.5" />, onRecipe)}
        {action('Copy', <Copy className="h-4.5 w-4.5" />, onCopy)}
        {action('Delete', <Trash2 className="h-4.5 w-4.5" />, onDelete, 'text-rose-300')}
      </div>
    </div>,
    document.getElementById('joule-portal-root') ?? document.body
  );
}
