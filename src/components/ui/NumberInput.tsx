import { useState, type InputHTMLAttributes, type Ref } from 'react';

interface NumberInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'type' | 'inputMode'> {
  value: string | number;
  onChange: (value: string) => void;
  /** Whole numbers only */
  whole?: boolean;
  /** A digit that makes the number larger than this is not taken, so no number outgrows its field */
  max?: number;
  ref?: Ref<HTMLInputElement>;
}

/** Keeps digits and one decimal point with two decimals; a comma counts as the point. */
const clean = (raw: string, whole: boolean) => {
  const [int = '', ...rest] = raw.replace(/,/g, '.').replace(/[^\d.]/g, '').split('.');
  const digits = int.replace(/^0+(?=\d)/, '');
  return whole || rest.length === 0 ? digits : `${digits}.${rest.join('').slice(0, 2)}`;
};

/** What the field holds after typing. Above `max` only a smaller number than before is taken. */
export function typedNumber(raw: string, before: string, max: number, whole = false): string {
  const next = clean(raw, whole);
  return Number(next) > max && Number(next) >= Number(before) ? before : next;
}

/**
 * The one number field of the app, without a style of its own. The browser's `type="number"` also
 * takes "e", "+" and "-" and hides what was typed; here only a number can go in.
 */
export function NumberInput({ value, onChange, whole = false, max = 99_999, onBlur, ref, ...input }: NumberInputProps) {
  // What was typed stays as typed ("1." or empty) while it means the same number as the value
  const [draft, setDraft] = useState<string | null>(null);
  const outer = String(value ?? '');
  const shown = draft !== null && (Number(draft) || 0) === (Number(outer) || 0) ? draft : outer;

  return (
    <input
      maxLength={8}
      autoComplete="off"
      {...input}
      ref={ref}
      type="text"
      data-number
      inputMode={whole ? 'numeric' : 'decimal'}
      value={shown}
      onChange={(e) => {
        const next = typedNumber(e.target.value, shown, max, whole);
        setDraft(next);
        onChange(next);
      }}
      onBlur={(e) => {
        setDraft(null);
        onBlur?.(e);
      }}
    />
  );
}
