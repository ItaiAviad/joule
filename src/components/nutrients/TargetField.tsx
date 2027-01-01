import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { NumberInput } from '@/components/ui/NumberInput';
import { toDateKey } from '@/core/dates';
import { nutrientTarget } from '@/core/nutrientsCatalog';
import { withTarget } from '@/core/targets';
import { useDayTargets, useStorePick } from '@/store/useAppStore';
import type { NutrientProfile } from '@/types/nutrition';
import { nutrientInfo } from './nutrientInfo';

/**
 * The target of a nutrient, edited where it is shown. It counts from today on, so on an earlier
 * day it is only a number.
 */
export function TargetField({ nutrient, total }: { nutrient: keyof NutrientProfile; total: number }) {
  const { targets, updateTargets, selectedDate } = useStorePick('targets', 'updateTargets', 'selectedDate');
  const dayTargets = useDayTargets();
  // An empty field waits for the next digit; left empty, the target goes back to its default
  const [draft, setDraft] = useState<string | null>(null);
  const { label, unit, color } = nutrientInfo(nutrient);
  const editable = selectedDate >= toDateKey();
  const target = nutrientTarget(dayTargets, nutrient);
  const save = (value: number) => void updateTargets(withTarget(targets, nutrient, value));

  const shown = draft ?? (target ? String(target) : '');
  return (
    <label className={`block min-w-0 px-4 py-3 ${editable ? 'cursor-text' : ''}`}>
      <span className="flex items-center justify-between gap-2 text-[0.7rem] font-medium text-zinc-400 uppercase">
        <span className="flex items-center gap-1.5">
          Target
          {editable && <Pencil className="h-2.5 w-2.5 text-zinc-500" />}
        </span>
        {target && (
          <span className="tabular font-semibold" style={{ color }}>
            {Math.round((total / target) * 100)}%
          </span>
        )}
      </span>
      <span className="mt-1 flex items-baseline gap-1 text-xl leading-tight font-semibold text-white">
        {/* The hidden copy gives the field the width of its number, so the unit follows it */}
        <span className="tabular relative min-w-[1ch] pr-0.5">
          <span aria-hidden className="invisible">{shown || '–'}</span>
          <NumberInput
            aria-label={`${label} target`}
            disabled={!editable}
            value={shown}
            placeholder="–"
            onChange={(v) => {
              setDraft(v);
              if (Number(v) > 0) save(Number(v));
            }}
            onBlur={() => {
              if (draft === '') save(0);
              setDraft(null);
            }}
            className="tabular absolute inset-0 w-full bg-transparent p-0 leading-tight text-white opacity-100 outline-none placeholder:text-zinc-500"
          />
        </span>
        <span className="text-xs font-normal text-zinc-400">{unit}</span>
      </span>
    </label>
  );
}
