import type { InputHTMLAttributes } from 'react';
import { selectInputSilently } from './inputSelect';

interface LabeledInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'className'> {
  label: string;
  onChange: (value: string) => void;
}

/** Number field with a small capital label above it. Focus selects the old value. */
export function LabeledInput({ label, onChange, ...input }: LabeledInputProps) {
  return (
    <label className="block">
      <span className="text-[0.7rem] text-zinc-500 uppercase">{label}</span>
      <input
        type="number"
        inputMode="decimal"
        {...input}
        onFocus={(e) => selectInputSilently(e.currentTarget)}
        onChange={(e) => onChange(e.target.value)}
        className="glass-input tabular mt-1 w-full rounded-xl px-3 py-2 text-sm text-white"
      />
    </label>
  );
}
