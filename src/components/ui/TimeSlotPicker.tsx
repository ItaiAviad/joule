import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Clock } from 'lucide-react';
import { currentTimeSlot, formatHour, formatTime } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { DatePickerRow } from './DatePickerRow';

interface TimeSlotPickerProps {
  hour: number;
  minute?: number;
  onChange: (hour: number) => void;
  onChangeMinute?: (minute: number) => void;
  date?: string;
  onChangeDate?: (nextDate: string) => void;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTE_STEPS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

/**
 * Compact single-row inline Date + Time control with floating popovers.
 * Keeps food logging/editing calm and clutter-free while still offering fast 1-tap hour/minute & calendar access.
 */
export function TimeSlotPicker({
  hour,
  minute,
  onChange,
  onChangeMinute,
  date,
  onChangeDate,
}: TimeSlotPickerProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [openAbove, setOpenAbove] = useState(false);

  const now = currentTimeSlot();
  const displayMinute = minute ?? 0;
  const isAtNow = hour === now.hour && (minute === undefined || minute === now.minute);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggleOpen = () => {
    haptics.tap();
    if (!open) {
      const rect = rootRef.current?.getBoundingClientRect();
      if (rect) {
        const spaceBelow = window.innerHeight - rect.bottom;
        setOpenAbove(spaceBelow < 320 && rect.top > spaceBelow);
      }
    }
    setOpen((v) => !v);
  };

  const timeControl = (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={toggleOpen}
        aria-expanded={open}
        aria-label="Select time"
        className="flex h-11 w-full items-center gap-2 rounded-xl bg-[#31374B] px-3 text-left transition-colors hover:bg-[#2A2F42] active:scale-[0.99]"
      >
        <Clock className="h-3.5 w-3.5 shrink-0 text-[#A78BFA]" />
        <span className="tabular text-xs font-semibold text-white">
          {onChangeMinute ? formatTime(hour, displayMinute) : formatHour(hour)}
        </span>
        <ChevronDown
          className={`ml-auto h-3.5 w-3.5 shrink-0 text-zinc-500 transition-transform duration-150 ${
            open ? 'rotate-180 text-white' : ''
          }`}
        />
      </button>

      {open && (
        <div
          className={`absolute right-0 z-40 w-[280px] max-w-[calc(100vw-2rem)] space-y-2.5 rounded-2xl bg-[#23283A]/90 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_18px_44px_rgba(0,0,0,0.75)] backdrop-blur-2xl backdrop-saturate-150 ${
            openAbove ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="tabular text-xs font-semibold text-white">
              {onChangeMinute ? formatTime(hour, displayMinute) : formatHour(hour)}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isAtNow}
                tabIndex={isAtNow ? -1 : 0}
                aria-hidden={isAtNow}
                onClick={() => {
                  if (isAtNow) return;
                  haptics.tap();
                  onChange(now.hour);
                  onChangeMinute?.(now.minute);
                  setOpen(false);
                }}
                className={`h-7 rounded-lg bg-[#7C6CF6]/20 px-2.5 text-[0.76rem] font-semibold text-[#C4B5FD] transition-opacity duration-100 active:scale-95 hover:bg-[#7C6CF6]/30 ${
                  isAtNow ? 'pointer-events-none opacity-0' : 'opacity-100'
                }`}
              >
                Now
              </button>
              {onChangeMinute && (
                <input
                  type="number"
                  min={0}
                  max={59}
                  inputMode="numeric"
                  value={displayMinute}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => {
                    const v = Math.max(0, Math.min(59, Number(e.target.value) || 0));
                    onChangeMinute(v);
                  }}
                  aria-label="Exact minute"
                  className="tabular h-7 w-12 rounded-lg bg-white/[0.08] px-1.5 text-center text-xs font-semibold text-white focus:ring-2 focus:ring-[#7C6CF6]/60 focus:outline-none"
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-6 gap-1">
            {HOURS.map((h) => {
              const active = h === hour;
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onChange(h);
                    if (!onChangeMinute) setOpen(false);
                  }}
                  className={`tabular rounded-lg py-1.5 text-[0.76rem] font-semibold active:scale-95 ${
                    active
                      ? 'bg-[#7C6CF6] text-white'
                      : 'bg-white/[0.04] text-zinc-300 hover:bg-white/[0.1] hover:text-white'
                  }`}
                >
                  {String(h).padStart(2, '0')}
                </button>
              );
            })}
          </div>

          {onChangeMinute && (
            <div className="grid grid-cols-6 gap-1 border-t border-white/[0.06] pt-2">
              {MINUTE_STEPS.map((m) => {
                const active = displayMinute === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      onChangeMinute(m);
                      setOpen(false);
                    }}
                    className={`tabular rounded-lg py-1.5 text-[0.76rem] font-semibold active:scale-95 ${
                      active
                        ? 'bg-[#7C6CF6] text-white'
                        : 'bg-white/[0.04] text-zinc-400 hover:bg-white/[0.1] hover:text-white'
                    }`}
                  >
                    :{String(m).padStart(2, '0')}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (date !== undefined && onChangeDate) {
    return (
      <div className="grid grid-cols-2 gap-2">
        <DatePickerRow compact value={date} onChange={onChangeDate} />
        {timeControl}
      </div>
    );
  }

  return timeControl;
}
