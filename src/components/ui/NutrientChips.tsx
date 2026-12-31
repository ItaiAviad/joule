import { haptics } from '@/core/haptics';

interface NutrientChipsProps<K extends string> {
  options: readonly { key: K; shortLabel: string; unit: string }[];
  selected: readonly K[];
  /** Most chips that can be on at once */
  max?: number;
  onChange: (next: K[]) => void;
}

/** Wrapping on/off chips for choosing nutrients */
export function NutrientChips<K extends string>({ options, selected, max = Infinity, onChange }: NutrientChipsProps<K>) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(({ key, shortLabel, unit }) => {
        const active = selected.includes(key);
        return (
          <button
            key={key}
            type="button"
            aria-pressed={active}
            disabled={!active && selected.length >= max}
            onClick={() => {
              haptics.tap();
              onChange(active ? selected.filter((k) => k !== key) : [...selected, key]);
            }}
            className={`flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium transition-colors duration-100 active:scale-95 disabled:opacity-35 ${
              active ? 'glass-pill-violet' : 'glass-btn text-zinc-200'
            }`}
          >
            <span>{shortLabel}</span>
            <span className={`text-[0.7rem] ${active ? 'text-white/70' : 'text-zinc-500'}`}>{unit}</span>
          </button>
        );
      })}
    </div>
  );
}
