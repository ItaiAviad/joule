import { useEffect, useRef } from 'react';
import { Clock } from 'lucide-react';
import { currentTimeSlot, formatHour } from '@/core/dates';
import { haptics } from '@/core/haptics';

interface TimeSlotPickerProps {
  hour: number;
  onChange: (hour: number) => void;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);

/**
 * Tactile horizontal hour-pill strip (replaces clunky native <select>).
 * Auto-centers the active hour and offers a 1-tap "Now" snap.
 */
export function TimeSlotPicker({ hour, onChange }: TimeSlotPickerProps) {
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const mountedRef = useRef(false);
  const nowHour = currentTimeSlot().hour;

  useEffect(() => {
    activeRef.current?.scrollIntoView({
      behavior: mountedRef.current ? 'smooth' : 'instant',
      inline: 'center',
      block: 'nearest',
    });
    mountedRef.current = true;
  }, [hour]);

  return (
    <div className="space-y-2 rounded-2xl border border-white/[0.08] bg-[#161820] p-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
          <Clock className="h-3.5 w-3.5 text-zinc-500" />
          <span>Time</span>
          <span className="tabular font-semibold text-white">{formatHour(hour)}</span>
        </div>

        {hour !== nowHour && (
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onChange(nowHour);
            }}
            className="rounded-md bg-white/[0.07] px-2 py-0.5 text-[10px] font-semibold text-zinc-200 transition duration-100 active:scale-95 hover:bg-white/15"
          >
            Now ({formatHour(nowHour)})
          </button>
        )}
      </div>

      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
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
              className={`tabular shrink-0 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition duration-100 active:scale-95 ${
                active
                  ? 'bg-white text-black shadow-sm'
                  : 'border border-white/[0.07] bg-white/[0.03] text-zinc-400 hover:text-zinc-100'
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
