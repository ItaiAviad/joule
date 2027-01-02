import { useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { haptics } from '@/core/haptics';
import { Popover } from './Popover';

export interface FloatingSelectOption<T extends string | number> {
  value: T;
  label: string;
}

interface FloatingSelectProps<T extends string | number> {
  label?: string;
  value: T;
  options: FloatingSelectOption<T>[];
  onChange: (value: T) => void;
  displayValue?: string;
  compact?: boolean;
  /** One line of a list: the label at the left, the value at the right */
  row?: boolean;
  align?: 'left' | 'right';
}

export function FloatingSelect<T extends string | number>({
  label,
  value,
  options,
  onChange,
  displayValue,
  compact = false,
  row = false,
  align = 'left',
}: FloatingSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const toggleOpen = () => {
    haptics.tap();
    setOpen((v) => !v);
  };

  const currentLabel =
    displayValue ?? options.find((o) => o.value === value)?.label ?? String(value);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={toggleOpen}
        aria-expanded={open}
        className={`flex w-full items-center justify-between gap-2 text-left ${
          row
            ? 'h-11 px-3.5 active:bg-white/[0.04]'
            : `glass-btn rounded-xl active:scale-[0.98] ${compact ? 'h-12 px-3.5' : 'px-3 py-2.5'}`
        }`}
      >
        <div className={`min-w-0 ${row ? 'flex flex-1 items-center justify-between gap-3' : ''}`}>
          {label && !compact && (
            <div className={`truncate font-medium text-zinc-400 ${row ? 'text-xs' : 'text-[0.7rem] leading-4'}`}>
              {label}
            </div>
          )}
          <div className={`tabular truncate font-semibold text-white ${row ? 'text-xs' : 'text-sm leading-5'}`}>
            {currentLabel}
          </div>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-150 ${
            open ? 'rotate-180 text-white' : ''
          }`}
        />
      </button>

      {open && (
        <Popover anchor={rootRef} align={align} onClose={() => setOpen(false)} className="max-h-64! min-w-[140px] p-1.5">
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={String(opt.value)}
                type="button"
                onClick={() => {
                  haptics.tap();
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-xs font-medium ${
                  active
                    ? 'glass-pill-violet'
                    : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white active:bg-white/[0.06]'
                }`}
              >
                <span dir="auto" className="tabular text-left break-words">{opt.label}</span>
                {active && <Check className="h-3.5 w-3.5 shrink-0 text-accent-soft" />}
              </button>
            );
          })}
        </Popover>
      )}
    </div>
  );
}
