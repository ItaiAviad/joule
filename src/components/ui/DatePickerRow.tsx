import { useRef, useState } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, formatCompactDateLabel, formatDateLabel, fromDateKey, toDateKey } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { IconButton } from '@/components/ui/IconButton';
import { CalendarPanel } from './CalendarPanel';
import { Popover } from './Popover';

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
  const rootRef = useRef<HTMLDivElement | null>(null);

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
    setOpen((v) => !v);
  };

  const surfaceCls = surface === 'subtle' ? 'glass-input' : 'glass-btn';

  return (
    <div ref={rootRef} className="relative">
      {compact ? (
        <button
          type="button"
          onClick={toggleOpen}
          aria-expanded={open}
          aria-label="Select date"
          className={`flex h-11 w-full items-center gap-2 rounded-xl px-3 text-left active:scale-[0.99] ${surfaceCls}`}
        >
          <Calendar className="h-3.5 w-3.5 shrink-0 text-accent-soft" />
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
            <Calendar className="h-4 w-4 shrink-0 text-accent-soft" />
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
              <IconButton
                icon={<ChevronLeft className="h-4 w-4" />}
                label="Previous day"
                onClick={() => {
                  haptics.tap();
                  onChange(addDays(activeKey, -1));
                }}
              />
              <IconButton
                icon={<ChevronRight className="h-4 w-4" />}
                label="Next day"
                onClick={() => {
                  haptics.tap();
                  onChange(addDays(activeKey, 1));
                }}
              />
            </div>
          )}
        </div>
      )}

      {open && (
        <Popover anchor={rootRef} onClose={() => setOpen(false)} className="w-[300px]! p-3">
          <CalendarPanel
            value={value}
            allowYearPicker={allowYearPicker}
            markedDates={markedDates}
            onSelect={(key) => {
              onChange(key);
              setOpen(false);
            }}
          />
        </Popover>
      )}
    </div>
  );
}
