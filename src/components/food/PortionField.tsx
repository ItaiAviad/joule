import { fitNumber } from '@/core/nutrition';
import { fromGrams, toGrams } from '@/core/units';
import { unitName, type PortionUnit } from '@/core/portions';
import { NumberInput } from '@/components/ui/NumberInput';
import { FloatingSelect } from '@/components/ui/FloatingSelect';

/** Nobody logs 10 kg of one food; more than that is a typing error that no row could show */
const MAX_GRAMS = 9999;

interface PortionFieldProps {
  units: PortionUnit[];
  unit: PortionUnit;
  amount: string;
  onChange: (amount: string, unit: PortionUnit) => void;
}

/** Amount field (with its grams) beside the unit list, half each. A new unit keeps the same weight. */
export function PortionField({ units, unit, amount, onChange }: PortionFieldProps) {
  const grams = toGrams(Math.max(0, Number(amount) || 0), unit.gramsPerUnit);
  const isGrams = unit.key === 'std:g';

  return (
    <div className="grid grid-cols-2 gap-2">
      <div className="relative min-w-0">
        <NumberInput
          aria-label="Amount"
          max={MAX_GRAMS / unit.gramsPerUnit}
          value={amount}
          onChange={(v) => onChange(v, unit)}
          className={`glass-input tabular h-12 w-full rounded-xl pl-3.5 text-lg font-semibold text-white ${
            isGrams ? 'pr-3.5' : 'pr-16'
          }`}
        />
        {!isGrams && (
          <span className="tabular pointer-events-none absolute inset-y-0 right-3 flex items-center text-[0.76rem] text-zinc-500">
            ≈{fitNumber(grams)}g
          </span>
        )}
      </div>

      <div className="min-w-0">
        <FloatingSelect
          compact
          align="right"
          value={unit.key}
          displayValue={unitName(unit)}
          options={units.map((u) => ({ value: u.key, label: u.label }))}
          onChange={(key) => {
            const next = units.find((u) => u.key === key);
            if (!next || next.key === unit.key) return;
            onChange(String(grams > 0 ? fromGrams(grams, next.gramsPerUnit) : 1), next);
          }}
        />
      </div>
    </div>
  );
}
