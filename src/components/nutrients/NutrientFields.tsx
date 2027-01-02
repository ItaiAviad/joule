import { NumberInput } from '@/components/ui/NumberInput';
import type { NutrientKey, NutrientValues } from '@/core/nutrientForm';
import { TRACKABLE_NUTRIENTS } from '@/core/nutrientsCatalog';
import { NutrientSections } from './NutrientSections';

interface NutrientFieldsProps {
  values: NutrientValues;
  onChange: (key: NutrientKey, value: string) => void;
  /** Values that need a check */
  marked?: ReadonlySet<string>;
}

/** The nutrient card of the food popup, for typing: a tap anywhere on a row starts. The macros are in `MacroFields`. */
export function NutrientFields({ values, onChange, marked }: NutrientFieldsProps) {
  return (
    <NutrientSections
      nutrients={TRACKABLE_NUTRIENTS}
      renderRow={({ key, label, unit }) => (
        <label
          key={key}
          className={`flex h-10 cursor-text items-center gap-2 px-4 text-xs focus-within:bg-white/[0.05] ${
            marked?.has(key) ? 'bg-accent/25' : ''
          }`}
        >
          <span className="shrink-0 text-zinc-300">{label}</span>
          <NumberInput
            aria-label={`${label} (${unit})`}
            max={unit === 'g' ? 999.9 : undefined}
            value={values[key]}
            onChange={(v) => onChange(key, v)}
            placeholder="–"
            className="tabular h-full w-0 min-w-0 flex-1 bg-transparent text-right text-sm font-semibold text-white outline-none placeholder:font-normal placeholder:text-zinc-600"
          />
          <span className="w-6 shrink-0 text-zinc-500">{unit}</span>
        </label>
      )}
    />
  );
}
