import { NumberInput } from '@/components/ui/NumberInput';
import type { NutrientKey, NutrientValues } from '@/core/nutrientForm';
import { TRACKABLE_NUTRIENTS } from '@/core/nutrientsCatalog';
import { NUTRIENT_ROW, NutrientLine, NutrientSections } from './NutrientSections';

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
      renderRow={(nutrient) => {
        const { key, label, unit } = nutrient;
        return (
          <label
            key={key}
            className={`${NUTRIENT_ROW} cursor-text focus-within:bg-white/[0.05] ${marked?.has(key) ? 'bg-accent/25' : ''}`}
          >
            <NutrientLine nutrient={nutrient}>
              <NumberInput
                aria-label={`${label} (${unit})`}
                max={unit === 'g' ? 999.9 : undefined}
                value={values[key]}
                onChange={(v) => onChange(key, v)}
                placeholder="–"
                className="h-full w-0 min-w-0 flex-1 bg-transparent text-right outline-none placeholder:font-normal placeholder:text-zinc-600"
              />
            </NutrientLine>
          </label>
        );
      }}
    />
  );
}
