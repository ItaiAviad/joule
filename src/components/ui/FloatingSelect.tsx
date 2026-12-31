import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { haptics } from '@/core/haptics';
import { useBackHandler } from '@/hooks/useBackHandler';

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
  align?: 'left' | 'right';
}

export function FloatingSelect<T extends string | number>({
  label,
  value,
  options,
  onChange,
  displayValue,
  compact = false,
  align = 'left',
}: FloatingSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [openAbove, setOpenAbove] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useBackHandler(open, () => setOpen(false));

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
        setOpenAbove(spaceBelow < 240 && rect.top > spaceBelow);
      }
    }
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
        className={`glass-btn flex w-full items-center justify-between gap-2 rounded-xl text-left active:scale-[0.98] ${
          compact ? 'h-12 px-3.5' : 'px-3 py-2.5'
        }`}
      >
        <div className="min-w-0">
          {label && !compact && (
            <div className="truncate text-[0.7rem] font-medium text-zinc-400">{label}</div>
          )}
          <div className="tabular truncate text-sm font-semibold text-white">{currentLabel}</div>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-150 ${
            open ? 'rotate-180 text-white' : ''
          }`}
        />
      </button>

      {open && (
        <div
          className={`glass-floating animate-popover-in no-scrollbar absolute z-40 max-h-56 w-max min-w-[140px] max-w-[72vw] overflow-y-auto rounded-2xl p-1.5 ${
            openAbove ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          } ${align === 'right' ? 'right-0' : 'right-0 left-0'}`}
        >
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
                    ? 'bg-accent/25 text-white'
                    : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <span dir="auto" className="tabular text-left break-words">{opt.label}</span>
                {active && <Check className="h-3.5 w-3.5 shrink-0 text-accent-soft" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
