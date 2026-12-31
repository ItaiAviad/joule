import { useEffect, useRef, useState } from 'react';
import { BookmarkPlus, ChevronDown, X } from 'lucide-react';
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
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => {
          haptics.tap();
          setOpen((v) => !v);
        }}
        aria-label="Quick presets"
        title="Quick presets"
        className={`flex h-8 w-8 items-center justify-center rounded-lg active:scale-95 ${
          open
            ? 'bg-[#7C6CF6]/25 text-white'
            : 'text-zinc-400 hover:bg-white/[0.08] hover:text-white'
        }`}
      >
        <ChevronDown
          className={`h-4 w-4 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="absolute top-full right-0 z-30 mt-2 w-48 rounded-2xl bg-[#222636] p-1.5 shadow-[0_14px_36px_rgba(0,0,0,0.7)]">
          <div className="grid grid-cols-3 gap-1">
            {presets.map((val) => {
              const isSelected = currentAmount === val;
              const isPinned = savedPresets.includes(val);
              return (
                <div
                  key={val}
                  className={`relative flex items-center justify-center rounded-xl ${
                    isSelected
                      ? 'bg-[#7C6CF6] text-white'
                      : 'bg-white/[0.05] text-zinc-200 hover:bg-white/[0.1]'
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

          {pinGramsValue !== undefined && onPinGrams && (
            <button
              type="button"
              onClick={() => {
                onPinGrams(pinGramsValue);
                setOpen(false);
              }}
              className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-white/[0.06] py-1.5 text-[0.76rem] font-medium text-zinc-300 hover:bg-white/[0.1] hover:text-white"
            >
              <BookmarkPlus className="h-3.5 w-3.5 text-[#A78BFA]" />
              <span className="tabular">Save {pinGramsValue}g</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
