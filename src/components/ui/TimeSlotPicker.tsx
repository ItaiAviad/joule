import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { currentTimeSlot, formatHour, formatTime } from '@/core/dates';
import { haptics } from '@/core/haptics';

interface TimeSlotPickerProps {
  hour: number;
  minute?: number;
  onChange: (hour: number) => void;
  onChangeMinute?: (minute: number) => void;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTE_STEPS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

/**
 * Tactile horizontal hour-pill strip with pressable exact-time popover (HH:MM).
 * Positions instantly on the selected hour before paint (zero sliding animation).
 */
export function TimeSlotPicker({
  hour,
  minute,
  onChange,
  onChangeMinute,
}: TimeSlotPickerProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [exactOpen, setExactOpen] = useState(false);

  const now = currentTimeSlot();
  const displayMinute = minute ?? 0;
  const isAtNow = hour === now.hour && (minute === undefined || minute === now.minute);

  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const btn = activeRef.current;
    if (!scroller || !btn) return;
    const targetLeft = btn.offsetLeft - scroller.clientWidth / 2 + btn.clientWidth / 2;
    scroller.scrollLeft = Math.max(0, targetLeft);
  }, [hour]);

  useEffect(() => {
    if (!exactOpen) return;
    const onDown = (e: PointerEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setExactOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [exactOpen]);

  return (
    <div ref={popoverRef} className="relative space-y-2 rounded-2xl bg-[#1E2230] p-3">
      <div className="flex h-7 items-center justify-between">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
          <Clock className="h-3.5 w-3.5 text-zinc-500" />
          <span>Time</span>
          {onChangeMinute ? (
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                setExactOpen((v) => !v);
              }}
              className={`tabular rounded-lg px-1.5 py-0.5 font-semibold transition-colors active:scale-95 ${
                exactOpen
                  ? 'bg-[#7C6CF6]/25 text-white'
                  : 'text-white hover:bg-white/[0.08]'
              }`}
            >
              {formatTime(hour, displayMinute)}
            </button>
          ) : (
            <span className="tabular font-semibold text-white">{formatHour(hour)}</span>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            haptics.tap();
            onChange(now.hour);
            onChangeMinute?.(now.minute);
            setExactOpen(false);
          }}
          disabled={isAtNow}
          tabIndex={isAtNow ? -1 : 0}
          className={`h-7 rounded-lg bg-white/[0.08] px-2.5 text-[11px] font-semibold text-zinc-200 transition-opacity duration-100 active:scale-95 hover:bg-white/15 ${
            isAtNow ? 'pointer-events-none opacity-0' : 'opacity-100'
          }`}
        >
          Now ({formatTime(now.hour, now.minute)})
        </button>
      </div>

      {/* Floating exact minute picker when tapping the time */}
      {exactOpen && onChangeMinute && (
        <div className="absolute top-11 left-3 right-3 z-30 space-y-2 rounded-2xl bg-[#222636] p-3 shadow-[0_16px_40px_rgba(0,0,0,0.7)] ring-1 ring-white/[0.06]">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
              Exact Minute ({formatTime(hour, displayMinute)})
            </span>
            <input
              type="number"
              min={0}
              max={59}
              inputMode="numeric"
              value={displayMinute}
              onChange={(e) => {
                const v = Math.max(0, Math.min(59, Number(e.target.value) || 0));
                onChangeMinute(v);
              }}
              aria-label="Exact minute"
              className="tabular h-7 w-14 rounded-lg bg-white/[0.08] px-2 text-center text-xs font-semibold text-white focus:ring-2 focus:ring-[#7C6CF6]/60 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-6 gap-1">
            {MINUTE_STEPS.map((m) => {
              const active = displayMinute === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onChangeMinute(m);
                    setExactOpen(false);
                  }}
                  className={`tabular rounded-lg py-1.5 text-xs font-semibold active:scale-95 ${
                    active
                      ? 'bg-[#7C6CF6] text-white'
                      : 'bg-white/[0.05] text-zinc-300 hover:bg-white/[0.12] hover:text-white'
                  }`}
                >
                  :{String(m).padStart(2, '0')}
                </button>
              );
            })}
          </div>
        </div>
      )}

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
