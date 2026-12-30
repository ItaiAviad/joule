import { Check, ChevronLeft, ChevronRight, Pencil, Zap } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { addDays, formatDateLabel, toDateKey } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import type { NavTabId } from '@/types/dashboard';

interface DateHeaderProps {
  activeTab: NavTabId;
  editingGrid: boolean;
  onToggleEditGrid: () => void;
}

export function DateHeader({ activeTab, editingGrid, onToggleEditGrid }: DateHeaderProps) {
  const { selectedDate, setSelectedDate } = useAppStore();
  const today = toDateKey();
  const isToday = selectedDate === today;

  const shift = (delta: number) => {
    haptics.tap();
    setSelectedDate(addDays(selectedDate, delta));
  };

  // When editing home grid, hide date controls and show a clean Edit Mode bar
  if (activeTab === 'dashboard' && editingGrid) {
    return (
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-black/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <Pencil className="h-4 w-4 text-[#5B8DEF]" />
            <span className="text-sm font-semibold text-white">Edit Home Grid</span>
          </div>
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onToggleEditGrid();
            }}
            className="flex items-center gap-1 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-black transition duration-100 active:scale-95"
          >
            <Check className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>Done</span>
          </button>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-black/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-2.5">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.08] text-white">
            <Zap className="h-3.5 w-3.5 fill-white" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-white">
            {APP_CONFIG.name}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {(activeTab === 'dashboard' || activeTab === 'log' || activeTab === 'nutrients' || activeTab === 'body') && (
            <div className="flex items-center gap-0.5 rounded-full border border-white/[0.08] bg-[#111216] p-0.5">
              <button
                type="button"
                onClick={() => shift(-1)}
                aria-label="Previous day"
                className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 transition duration-100 active:scale-90 hover:text-white"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!isToday) {
                    haptics.tap();
                    setSelectedDate(today);
                  }
                }}
                className="min-w-[84px] px-1.5 text-center text-xs font-medium text-zinc-100"
              >
                {formatDateLabel(selectedDate, today)}
              </button>

              <button
                type="button"
                onClick={() => shift(1)}
                aria-label="Next day"
                className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 transition duration-100 active:scale-90 hover:text-white"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Single compact pencil icon button to edit Home Grid */}
          {activeTab === 'dashboard' && (
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onToggleEditGrid();
              }}
              aria-label="Edit home grid"
              title="Edit Home Grid"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-[#161820] text-zinc-300 transition duration-100 active:scale-90 hover:border-white/20 hover:text-white"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
