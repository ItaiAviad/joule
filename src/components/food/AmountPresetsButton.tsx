import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Plus, X } from 'lucide-react';
import { haptics } from '@/core/haptics';

interface AmountPresetsButtonProps {
  presets: readonly number[];
  unitSuffix: string;
  currentAmount: number;
  onSelect: (value: number) => void;
  savedPresets?: readonly number[];
  pinGramsValue?: number;
  onPinGrams?: (grams: number) => void;
  onRemoveSaved?: (grams: number) => void;
}

export function AmountPresetsButton({
  presets,
  unitSuffix,
  currentAmount,
  onSelect,
  savedPresets = [],
  pinGramsValue,
  onPinGrams,
  onRemoveSaved,
}: AmountPresetsButtonProps) {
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

  const toggleOpen = () => {
    haptics.tap();
    if (!open) {
      const rect = rootRef.current?.getBoundingClientRect();
      if (rect) {
        const spaceBelow = window.innerHeight - rect.bottom;
        setOpenAbove(spaceBelow < 220 && rect.top > spaceBelow);
      }
    }
    setOpen((v) => !v);
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={toggleOpen}
        aria-expanded={open}
        aria-label="Quick presets"
        title="Quick presets"
        className={`flex h-8 w-8 items-center justify-center rounded-lg active:scale-95 ${
          open
            ? 'glass-accent-violet text-white'
            : 'text-zinc-400 hover:bg-white/[0.08] hover:text-white'
        }`}
      >
        <ChevronDown
          className={`h-4 w-4 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          className={`absolute right-0 z-40 w-48 rounded-2xl bg-[#1E2333]/95 p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_18px_44px_rgba(0,0,0,0.78)] backdrop-blur-2xl backdrop-saturate-150 ${
            openAbove ? 'bottom-full mb-2' : 'top-full mt-2'
          }`}
        >
          <div className="grid grid-cols-3 gap-1.5">
            {presets.map((val) => {
              const isSelected = Number.isFinite(currentAmount) && Math.abs(currentAmount - val) < 0.001;
              const isPinned = savedPresets.includes(val);
              return (
                <div
                  key={val}
                  className={`relative flex items-center justify-center rounded-xl ${
                    isSelected
                      ? 'glass-accent-violet text-white'
                      : 'glass-btn text-zinc-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      onSelect(val);
                      setOpen(false);
                    }}
                    className="tabular w-full py-1.5 text-xs font-medium active:scale-95"
                  >
                    {val}
                    {unitSuffix}
                  </button>
                  {isPinned && onRemoveSaved && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveSaved(val);
                      }}
                      aria-label={`Remove ${val}${unitSuffix}`}
                      className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#181C26] text-zinc-400 hover:text-rose-400"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {pinGramsValue !== undefined &&
            pinGramsValue > 0 &&
            !presets.includes(pinGramsValue) &&
            onPinGrams && (
            <button
              type="button"
              onClick={() => {
                onPinGrams(pinGramsValue);
                setOpen(false);
              }}
              className="glass-btn mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-xl py-1.5 text-[0.76rem] font-medium text-zinc-200 active:scale-95 hover:text-white"
            >
              <Plus className="h-3.5 w-3.5 text-[#A78BFA]" />
              <span className="tabular">Add {pinGramsValue}g preset</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
