import { ChevronLeft, ChevronRight, Zap } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { addDays, formatDateLabel, toDateKey } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';

export function DateHeader() {
  const { selectedDate, setSelectedDate } = useAppStore();
  const today = toDateKey();
  const isToday = selectedDate === today;

  const shift = (delta: number) => {
    haptics.tap();
    setSelectedDate(addDays(selectedDate, delta));
  };

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-black/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-lg items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
            <Zap className="h-4 w-4 fill-emerald-400" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-white">
            {APP_CONFIG.name}
          </span>
        </div>

        <div className="flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#0B0D10] p-0.5">
          <button
            type="button"
            onClick={() => shift(-1)}
            aria-label="Previous day"
            className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 transition active:scale-90 hover:text-white"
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
            className="min-w-[92px] px-2 text-center text-xs font-medium text-zinc-100"
          >
            {formatDateLabel(selectedDate, today)}
          </button>

          <button
            type="button"
            onClick={() => shift(1)}
            aria-label="Next day"
            className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 transition active:scale-90 hover:text-white"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
