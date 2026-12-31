import { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, formatCompactDateLabel, formatDateLabel, fromDateKey, toDateKey } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { CalendarPanel } from './CalendarPanel';

interface DatePickerRowProps {
  value: string; // YYYY-MM-DD (or '' when unset)
  onChange: (next: string) => void;
  label?: string;
  optional?: boolean;
  emptyLabel?: string;
  allowYearPicker?: boolean;
  hideSteppers?: boolean;
  compact?: boolean;
  markedDates?: Set<string>;
  surface?: 'default' | 'subtle';
}

export function DatePickerRow({
  value,
  onChange,
  label = 'Date',
  optional = false,
  emptyLabel = 'Select',
  allowYearPicker = false,
  hideSteppers = false,
  compact = false,
  markedDates,
  surface = 'default',
}: DatePickerRowProps) {
  const today = toDateKey();
  const hasValue = Boolean(value);
  const activeKey = value || today;

  const [open, setOpen] = useState(false);
  const [openAbove, setOpenAbove] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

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

  const shortDateSub = fromDateKey(activeKey).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });

  const friendlyLabel = hasValue
    ? compact
      ? formatCompactDateLabel(activeKey, today)
      : allowYearPicker
        ? fromDateKey(activeKey).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })
        : formatDateLabel(activeKey, today)
    : emptyLabel;
  const showShortSub =
    !compact &&
    hasValue &&
    !allowYearPicker &&
    (friendlyLabel === 'Today' || friendlyLabel === 'Yesterday' || friendlyLabel === 'Tomorrow');

  const toggleOpen = () => {
    haptics.tap();
    if (!open) {
      const rect = rootRef.current?.getBoundingClientRect();
      if (rect) {
        const spaceBelow = window.innerHeight - rect.bottom;
        setOpenAbove(spaceBelow < 310 && rect.top > spaceBelow);
      }
    }
    setOpen((v) => !v);
  };

  const surfaceCls = surface === 'subtle' ? 'bg-black/25' : 'bg-[#31374B]';

  return (
    <div ref={rootRef} className="relative">
      {compact ? (
        <button
          type="button"
          onClick={toggleOpen}
          aria-expanded={open}
          aria-label="Select date"
          className={`flex h-11 w-full items-center gap-2 rounded-xl px-3 text-left transition-colors hover:bg-[#2A2F42] active:scale-[0.99] ${surfaceCls}`}
        >
          <Calendar className="h-3.5 w-3.5 shrink-0 text-[#A78BFA]" />
          <span
            className={`truncate text-xs font-semibold ${
              hasValue ? 'text-white' : 'font-normal text-zinc-500'
            }`}
          >
            {friendlyLabel}
          </span>
          <ChevronDown
            className={`ml-auto h-3.5 w-3.5 shrink-0 text-zinc-500 transition-transform duration-150 ${
              open ? 'rotate-180 text-white' : ''
            }`}
          />
        </button>
      ) : (
        <div className={`flex h-12 items-center justify-between gap-2 rounded-xl px-2.5 ${surfaceCls}`}>
          <button
            type="button"
            onClick={toggleOpen}
            aria-expanded={open}
            className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-xl px-2 text-left transition-colors hover:bg-white/[0.06] active:scale-[0.99]"
          >
            <Calendar className="h-4 w-4 shrink-0 text-[#A78BFA]" />
            {label && (
              <span className="shrink-0 text-[0.76rem] font-medium text-zinc-400">
                {label}
                {optional && !hasValue && (
                  <span className="ml-1 text-[0.7rem] font-normal text-zinc-600">optional</span>
                )}
              </span>
            )}
            <span
              className={`truncate text-xs font-semibold ${
                hasValue ? 'text-white' : 'font-normal text-zinc-500'
              }`}
            >
              {friendlyLabel}
            </span>
            {showShortSub && (
              <span className="tabular shrink-0 text-[0.76rem] text-zinc-500">{shortDateSub}</span>
            )}
            <ChevronDown
              className={`ml-auto h-3.5 w-3.5 shrink-0 text-zinc-500 transition-transform duration-150 ${
                open ? 'rotate-180 text-white' : ''
              }`}
            />
          </button>

          {!hideSteppers && (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onChange(addDays(activeKey, -1));
                }}
                aria-label="Previous day"
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 active:scale-95 hover:bg-white/[0.12] hover:text-white"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onChange(addDays(activeKey, 1));
                }}
                aria-label="Next day"
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 active:scale-95 hover:bg-white/[0.12] hover:text-white"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {open && (
        <div
          className={`absolute z-40 rounded-2xl bg-[#23283A]/90 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_18px_44px_rgba(0,0,0,0.75)] backdrop-blur-2xl backdrop-saturate-150 ${
            compact ? 'left-0 w-[280px] max-w-[calc(100vw-2rem)]' : 'right-0 left-0'
          } ${openAbove ? 'bottom-full mb-1.5' : 'top-full mt-1.5'}`}
        >
          <CalendarPanel
            value={value}
            allowYearPicker={allowYearPicker}
            markedDates={markedDates}
            onSelect={(key) => {
              onChange(key);
              setOpen(false);
            }}
          />
        </div>
      )}
    </div>
  );
}
