import { useRef, useState } from 'react';
import { Calendar, ChevronDown } from 'lucide-react';
import { diffDays, formatDay, fromDateKey, otherYear, toDateKey } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { CalendarPanel } from './CalendarPanel';
import { Popover } from './Popover';

interface DatePickerRowProps {
  value: string; // YYYY-MM-DD (or '' when unset)
  onChange: (next: string) => void;
  label?: string;
  optional?: boolean;
  emptyLabel?: string;
  allowYearPicker?: boolean;
  /** For half a row: no label, a short date */
  compact?: boolean;
  /** Always the date, never "Yesterday": for a row that has that name beside it */
  dateOnly?: boolean;
  markedDates?: Set<string>;
}

export function DatePickerRow({
  value,
  onChange,
  label = 'Date',
  optional = false,
  emptyLabel = 'Select',
  allowYearPicker = false,
  compact = false,
  dateOnly = false,
  markedDates,
}: DatePickerRowProps) {
  const today = toDateKey();
  const hasValue = Boolean(value);
  const activeKey = value || today;

  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const dateText = (year?: 'numeric') =>
    fromDateKey(activeKey).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year });
  const named = !dateOnly && Math.abs(diffDays(activeKey, today)) <= 1;
  let text = emptyLabel;
  /** In gray behind it: the date of "Today", or the year when it is not this year */
  let aside = '';
  if (hasValue && allowYearPicker) {
    text = dateText('numeric');
  } else if (hasValue) {
    text = dateOnly ? dateText() : formatDay(activeKey, today, compact ? undefined : 'short');
    aside = named ? (compact ? '' : dateText()) : otherYear(activeKey, today);
  }

  const toggleOpen = () => {
    haptics.tap();
    setOpen((v) => !v);
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={toggleOpen}
        aria-expanded={open}
        aria-label={compact ? 'Select date' : undefined}
        className={`glass-btn flex h-12 w-full items-center rounded-xl text-left active:scale-[0.99] ${
          compact ? 'gap-1.5 px-3' : 'gap-2 px-3.5'
        }`}
      >
        <Calendar className="h-3.5 w-3.5 shrink-0 text-accent-soft" />
        {!compact && label && (
          <span className="shrink-0 text-[0.76rem] font-medium text-zinc-400">
            {label}
            {optional && !hasValue && (
              <span className="ml-1 text-[0.7rem] font-normal text-zinc-600">optional</span>
            )}
          </span>
        )}
        <span className={`truncate text-xs font-semibold ${hasValue ? 'text-white' : 'font-normal text-zinc-500'}`}>
          {text}
        </span>
        {aside && <span className={`tabular shrink-0 text-zinc-500 ${compact ? 'text-[0.68rem]' : 'text-[0.76rem]'}`}>{aside}</span>}
        <ChevronDown
          className={`ml-auto h-3.5 w-3.5 shrink-0 text-zinc-500 transition-transform duration-150 ${
            open ? 'rotate-180 text-white' : ''
          }`}
        />
      </button>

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
