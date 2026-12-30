import { useLayoutEffect, useRef } from 'react';
import { Clock } from 'lucide-react';
import { currentTimeSlot, formatHour } from '@/core/dates';
import { haptics } from '@/core/haptics';

interface TimeSlotPickerProps {
  hour: number;
  onChange: (hour: number) => void;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);

/**
 * Tactile horizontal hour-pill strip.
 * Positions instantly on the selected hour before paint (zero sliding animation).
 */
export function TimeSlotPicker({ hour, onChange }: TimeSlotPickerProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const nowHour = currentTimeSlot().hour;

  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const btn = activeRef.current;
    if (!scroller || !btn) return;
    const targetLeft = btn.offsetLeft - scroller.clientWidth / 2 + btn.clientWidth / 2;
    scroller.scrollLeft = Math.max(0, targetLeft);
  }, [hour]);

  return (
    <div className="space-y-2 rounded-2xl bg-[#1E2230] p-3">
      <div className="flex h-7 items-center justify-between">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
          <Clock className="h-3.5 w-3.5 text-zinc-500" />
          <span>Time</span>
          <span className="tabular font-semibold text-white">{formatHour(hour)}</span>
        </div>

        <button
          type="button"
          onClick={() => {
            haptics.tap();
            onChange(nowHour);
          }}
          disabled={hour === nowHour}
          tabIndex={hour === nowHour ? -1 : 0}
          className={`h-7 rounded-lg bg-white/[0.08] px-2.5 text-[11px] font-semibold text-zinc-200 transition-opacity duration-100 active:scale-95 hover:bg-white/15 ${
            hour === nowHour ? 'pointer-events-none opacity-0' : 'opacity-100'
          }`}
        >
          Now ({formatHour(nowHour)})
        </button>
      </div>

      <div ref={scrollerRef} className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
        {HOURS.map((h) => {
          const active = h === hour;
          return (
            <button
              key={h}
              ref={active ? activeRef : undefined}
              type="button"
              onClick={() => {
                haptics.tap();
                onChange(h);
              }}
              className={`tabular shrink-0 rounded-xl px-3 py-2 text-xs font-semibold active:scale-95 ${
                active
                  ? 'bg-white text-black shadow-sm'
                  : 'bg-[#262B3C] text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {formatHour(h)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
