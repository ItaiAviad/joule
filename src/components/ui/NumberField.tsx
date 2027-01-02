import type { Ref } from 'react';
import { NumberInput } from './NumberInput';

interface NumberFieldProps {
  label: string;
  /** Shown behind the number, such as "g" */
  unit?: string;
  value: string | number;
  onChange: (value: string) => void;
  whole?: boolean;
  /** Largest number it takes, see `NumberInput` */
  max?: number;
  optional?: boolean;
  /** Replaces the label while the field is empty, such as a calculated value */
  placeholder?: string;
  /** Violet ring, for a value that needs a check */
  highlighted?: boolean;
  required?: boolean;
  ref?: Ref<HTMLInputElement>;
}

/**
 * Number field with its name inside: the name fills the empty field and moves behind the number
 * once there is one, so every number on a form stays clear. Use it for every labeled number.
 */
export function NumberField({
  label,
  unit,
  value,
  onChange,
  whole,
  max,
  optional,
  placeholder,
  highlighted,
  required,
  ref,
}: NumberFieldProps) {
  const filled = value !== '';
  return (
    <label
      className={`glass-input flex h-12 w-full min-w-0 cursor-text items-center gap-2 rounded-xl px-3.5 ${
        highlighted ? 'ring-1 ring-accent-soft/70' : ''
      }`}
    >
      <NumberInput
        ref={ref}
        value={value}
        onChange={onChange}
        whole={whole}
        max={max}
        required={required}
        aria-label={unit ? `${label} (${unit})` : label}
        placeholder={placeholder ?? (unit ? `${label} (${unit})` : label)}
        className="tabular w-0 min-w-0 flex-1 bg-transparent text-sm font-semibold text-white outline-none placeholder:font-normal placeholder:text-zinc-500"
      />
      {(filled || placeholder || optional) && (
        <span className="shrink-0 text-[0.72rem] text-zinc-500">
          {filled || placeholder ? [label, unit].filter(Boolean).join(' ') : 'optional'}
        </span>
      )}
    </label>
  );
}
